"""
Shopify Announcement App — FastAPI MIRROR (preview-only)
========================================================
The authoritative implementation is the Node/Express MERN code in /app/server.
This FastAPI file exists solely so the supervisor-managed preview environment
serves the *same* REST contract as the Express server. Both are kept in sync.

Endpoints (all prefixed with /api):
    GET  /api/health
    GET  /api/announcement
    GET  /api/announcement/history
    POST /api/announcement   body: { "text": "..." }
"""
import os
import logging
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv()

log = logging.getLogger("shopify-announcement")
logging.basicConfig(level=logging.INFO)

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ.get("DB_NAME", "shopify_announcement")
CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "*").split(",")

SHOPIFY_SHOP = os.environ.get("SHOPIFY_SHOP")
SHOPIFY_ADMIN_TOKEN = os.environ.get("SHOPIFY_ADMIN_TOKEN")
SHOPIFY_API_VERSION = os.environ.get("SHOPIFY_API_VERSION", "2025-01")

app = FastAPI(title="Shopify Announcement App")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def allow_shopify_iframe(request, call_next):
    """Allow this admin app to be embedded inside the Shopify Admin iframe."""
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = (
        "frame-ancestors https://*.myshopify.com https://admin.shopify.com"
    )
    if "x-frame-options" in response.headers:
        del response.headers["x-frame-options"]
    return response

mongo_client = AsyncIOMotorClient(MONGO_URL)
db = mongo_client[DB_NAME]
announcements = db["announcements"]


class AnnouncementIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)


def _doc_to_json(doc: dict) -> dict:
    if not doc:
        return doc
    doc["id"] = str(doc.pop("_id"))
    for k, v in list(doc.items()):
        if isinstance(v, datetime):
            doc[k] = v.isoformat()
    return doc


async def upsert_shopify_metafield(text: str) -> dict[str, Any]:
    """Upsert shop metafield: namespace=my_app, key=announcement."""
    if not (SHOPIFY_SHOP and SHOPIFY_ADMIN_TOKEN):
        return {
            "ok": False,
            "skipped": True,
            "reason": "Shopify credentials not configured (SHOPIFY_SHOP / SHOPIFY_ADMIN_TOKEN missing).",
        }
    base = f"https://{SHOPIFY_SHOP}/admin/api/{SHOPIFY_API_VERSION}/graphql.json"
    headers = {
        "X-Shopify-Access-Token": SHOPIFY_ADMIN_TOKEN,
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.post(base, headers=headers, json={"query": "query { shop { id } }"})
        r.raise_for_status()
        shop_id = r.json()["data"]["shop"]["id"]

        mutation = """
        mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
          metafieldsSet(metafields: $metafields) {
            metafields { id namespace key value type ownerType }
            userErrors { field message code }
          }
        }
        """
        variables = {
            "metafields": [
                {
                    "ownerId": shop_id,
                    "namespace": "my_app",
                    "key": "announcement",
                    "type": "single_line_text_field",
                    "value": text,
                }
            ]
        }
        r2 = await client.post(base, headers=headers, json={"query": mutation, "variables": variables})
        r2.raise_for_status()
        body = r2.json()
        if body.get("errors"):
            raise RuntimeError(str(body["errors"]))
        payload = body["data"]["metafieldsSet"]
        if payload["userErrors"]:
            raise RuntimeError(str(payload["userErrors"]))
        mf = payload["metafields"][0]
        return {"ok": True, "metafieldId": mf["id"], "shop": SHOPIFY_SHOP}


@app.get("/api/health")
async def health():
    return {"ok": True, "service": "shopify-announcement", "ts": datetime.now(timezone.utc).isoformat()}


@app.get("/api/announcement")
async def get_announcement():
    doc = await announcements.find_one(sort=[("createdAt", -1)])
    return {"announcement": _doc_to_json(doc) if doc else None}


@app.get("/api/announcement/history")
async def get_history():
    cursor = announcements.find().sort("createdAt", -1).limit(25)
    items = [_doc_to_json(d) async for d in cursor]
    return {"items": items}


@app.post("/api/announcement")
async def save_announcement(payload: AnnouncementIn):
    now = datetime.now(timezone.utc)
    doc = {
        "text": payload.text.strip(),
        "shop": None,
        "metafieldId": None,
        "syncedToShopify": False,
        "syncError": None,
        "createdAt": now,
        "updatedAt": now,
    }
    insert_res = await announcements.insert_one(doc)
    doc["_id"] = insert_res.inserted_id

    try:
        sync = await upsert_shopify_metafield(doc["text"])
        update: dict[str, Optional[Any]] = {
            "syncedToShopify": bool(sync.get("ok")),
            "metafieldId": sync.get("metafieldId"),
            "shop": sync.get("shop"),
            "syncError": sync.get("reason") if sync.get("skipped") else None,
            "updatedAt": datetime.now(timezone.utc),
        }
        await announcements.update_one({"_id": insert_res.inserted_id}, {"$set": update})
        doc.update(update)
        return {"announcement": _doc_to_json(doc), "sync": sync}
    except Exception as exc:  # noqa: BLE001
        log.exception("Shopify sync failed")
        err = str(exc)
        await announcements.update_one(
            {"_id": insert_res.inserted_id},
            {"$set": {"syncedToShopify": False, "syncError": err, "updatedAt": datetime.now(timezone.utc)}},
        )
        doc["syncError"] = err
        raise HTTPException(status_code=502, detail={"announcement": _doc_to_json(doc), "error": "Shopify sync failed", "details": err})
