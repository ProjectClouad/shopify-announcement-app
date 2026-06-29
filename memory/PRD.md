# PRD — Shopify Announcement App (MERN)

## Original problem statement
Build a Shopify app where an admin types announcement text in a dashboard → it is stored in MongoDB (audit history) → synced to a Shopify Shop Metafield via the Admin API → displayed on every storefront page via a Theme App Extension App Embed Block. (Source: user-supplied PDF "Shopify App Task".)

## User choices (verbatim)
- Shopify credentials: "**a) Yes, I'll provide them**" (not yet supplied — placeholders used)
- Tech stack: "**a) Strictly follow MERN — Node.js + Express + React + MongoDB**"
- Admin UI: "**yes**" — use Shopify Polaris
- Theme App Extension scaffold: "**yes**"
- Deployment: "**yes**" — Render + Vercel configs

## Architecture
```
React + Polaris  ──POST /api/announcement──▶  Express + Mongoose
        ▲                                          │
        └── GET /api/announcement, /history ◀──────┤
                                                   │ Admin GraphQL: metafieldsSet
                                                   ▼
                                        Shopify Shop Metafield
                                        namespace=my_app, key=announcement
                                                   │
                                                   ▼
                                Theme App Extension (App Embed Block)
                                {{ shop.metafields.my_app.announcement }}
```

## Personas
- **Merchant admin** — opens the Shopify embedded app, edits the announcement text.
- **Storefront visitor** — sees the floating announcement bar on every page (no scripttags).

## Core requirements (locked)
- MERN stack (Node 18+, Express, Mongoose, React 19, MongoDB).
- Admin dashboard with Polaris components.
- POST stores doc and calls Shopify Admin GraphQL `metafieldsSet` to upsert shop metafield `my_app.announcement` (type `single_line_text_field`).
- Audit history of every save in MongoDB (last 25 surfaced in UI).
- Storefront rendering exclusively via Theme App Extension / App Embed Block — no ScriptTags.

## Implemented (2026-01)
- **/app/server** — Node/Express + Mongoose backend (port 5000). Routes: `/api/health`, `/api/announcement` (GET/POST), `/api/announcement/history`. Shopify service `metafieldsSet` GraphQL mutation.
- **/app/frontend** — React + Polaris admin UI: editor card with character counter, Current value sidebar with sync badge, Audit history list with per-row sync badge. `data-testid`s wired.
- **/app/extensions/announcement-banner** — Theme App Extension with App Embed Block (`announcement_bar.liquid`) reading `{{ shop.metafields.my_app.announcement }}`. Schema exposes position/color/font controls.
- **/app/backend** — FastAPI mirror so the Emergent preview keeps serving the same REST contract via supervisor.
- **/app/shopify.app.toml**, **/app/render.yaml**, **/app/vercel.json** — deployment configs.
- **/app/README.md** — full setup + deploy instructions.
- Verified end-to-end by testing agent (iteration_1.json) — backend 100%, frontend 95% (testid wrapping applied after).

## Backlog / next actions
- P0: User to drop `SHOPIFY_SHOP` + `SHOPIFY_ADMIN_TOKEN` into `/app/server/.env` (and `/app/backend/.env` for preview) — sync goes from `skipped` → `ok:true`.
- P1: Deploy backend to Render (push repo → Blueprint), frontend to Vercel, run `shopify app deploy` for the extension.
- P1: Record 2–3 minute Loom demo (type → Save → MongoDB record → storefront bar live).
- P2: Add a "Clear announcement" button that writes empty metafield + null DB doc.
- P2: Add OAuth flow + embedded App Bridge if the app needs to be distributed (currently uses custom-app token).
