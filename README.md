# Shopify Announcement App (MERN)

A small Shopify admin app that lets a merchant type an announcement once and have it appear on every page of the storefront.

```
Admin Dashboard (React + Polaris)
        │ POST /api/announcement
        ▼
Express + MongoDB  ─── persists every save (audit history)
        │ Admin GraphQL API
        ▼
Shopify Shop Metafield   namespace=my_app  key=announcement
        │
        ▼
Theme App Extension (App Embed Block)  →  renders floating bar on storefront
```

## Repository layout

```
.
├── server/                        # Node.js + Express + Mongoose (MERN backend)
│   ├── src/index.js
│   ├── src/routes/announcement.js
│   ├── src/models/Announcement.js
│   ├── src/services/shopify.js    # Admin GraphQL metafield upsert
│   └── .env.example
├── frontend/                      # React + Shopify Polaris (admin dashboard)
│   └── src/App.js
├── extensions/
│   └── announcement-banner/       # Theme App Extension (App Embed Block)
│       ├── shopify.extension.toml
│       └── blocks/announcement_bar.liquid
├── shopify.app.toml               # Shopify CLI app config
├── render.yaml                    # one-click Render deploy
├── vercel.json                    # Vercel deploy (frontend)
└── backend/                       # FastAPI mirror used only by the Emergent preview
```

> The authoritative backend for the submission is **`/server`** (Node/Express).
> `/backend` exists only so the live preview URL on Emergent continues to respond — it implements the same REST contract.

## How it works

1. The admin opens the React + Polaris dashboard and types a message.
2. Clicking **Save** sends `POST /api/announcement` to Express.
3. Express inserts a new document into MongoDB (`{ text, createdAt, syncedToShopify, ... }`) so we keep a full audit history.
4. Express then calls the **Shopify Admin GraphQL API** `metafieldsSet` mutation, writing the value into the **Shop metafield** `my_app.announcement` (type `single_line_text_field`).
5. The Theme App Extension `announcement-banner` (App Embed Block) reads `{{ shop.metafields.my_app.announcement }}` from Liquid and renders a floating bar on every storefront page — no ScriptTags.

## Prerequisites

- Node 18+
- MongoDB (local or Atlas)
- Shopify Partner account + a development store
- A custom app on that store with the scopes `read_metafields, write_metafields` and an **Admin API access token** (`shpat_…`)
- Shopify CLI (`npm i -g @shopify/cli @shopify/app`) if you want to deploy the theme app extension

## Setup

### 1. Backend (`/server`)

```bash
cd server
cp .env.example .env       # then fill in SHOPIFY_SHOP and SHOPIFY_ADMIN_TOKEN
yarn install
yarn dev                   # runs on http://localhost:5000
```

`.env`:

```env
PORT=5000
MONGO_URL=mongodb://localhost:27017
DB_NAME=shopify_announcement
CORS_ORIGINS=*

SHOPIFY_SHOP=your-store.myshopify.com
SHOPIFY_ADMIN_TOKEN=shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
SHOPIFY_API_VERSION=2025-01
```

### 2. Admin frontend (`/frontend`)

```bash
cd frontend
echo "REACT_APP_BACKEND_URL=http://localhost:5000" > .env
yarn install
yarn start                 # http://localhost:3000
```

### 3. Theme App Extension (`/extensions/announcement-banner`)

```bash
# from repo root
shopify app dev            # pushes the extension to your dev store
```

Then in your dev store: **Online Store → Themes → Customize → App embeds → Announcement Bar → Enable**.

## API reference

| Method | Path                          | Body            | Description                                      |
| ------ | ----------------------------- | --------------- | ------------------------------------------------ |
| GET    | `/api/health`                 | —               | Health probe                                     |
| GET    | `/api/announcement`           | —               | Latest announcement                              |
| GET    | `/api/announcement/history`   | —               | Last 25 announcements (audit log)                |
| POST   | `/api/announcement`           | `{ "text": …}` | Save + sync to Shopify Shop metafield            |

## Storefront Liquid (the only part that runs on the storefront)

```liquid
{% assign announcement_text = shop.metafields.my_app.announcement %}
{% if announcement_text != blank %}
  <div id="app-announcement-bar" style="position:fixed;top:0;left:0;right:0;z-index:9999;background:#111;color:#fff;text-align:center;padding:10px;">
    {{ announcement_text }}
  </div>
{% endif %}
```

(see `extensions/announcement-banner/blocks/announcement_bar.liquid` for the full version with App Embed settings).

## Deployment

### Backend → Render
`render.yaml` is included. Push to GitHub, click "New → Blueprint" on Render, point at this repo, set the env vars, done.

### Frontend → Vercel
`vercel.json` is included. Import the repo into Vercel, set the root directory to `frontend/`, add `REACT_APP_BACKEND_URL` (pointing at your Render URL), deploy.

### Theme App Extension
```bash
shopify app deploy
```

## Audit log

Every save is stored in MongoDB:

```json
{
  "_id": "…",
  "text": "Free shipping on orders over $50",
  "shop": "your-store.myshopify.com",
  "metafieldId": "gid://shopify/Metafield/…",
  "syncedToShopify": true,
  "syncError": null,
  "createdAt": "2026-01-15T08:21:00.000Z",
  "updatedAt": "2026-01-15T08:21:00.000Z"
}
```

You can inspect it in MongoDB Compass / Atlas (`shopify_announcement.announcements`) — perfect for the video demo.

## Why no ScriptTags?
ScriptTags are deprecated for storefront customisation. This app uses a **Theme App Extension** with an **App Embed Block**, the modern Shopify pattern, and reads the value via the Liquid shop metafield reference.
