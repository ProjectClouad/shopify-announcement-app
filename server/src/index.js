/**
 * Shopify Announcement App - Express server
 *
 * Endpoints (all prefixed with /api):
 *   GET  /api/announcement           -> current announcement (latest record)
 *   POST /api/announcement           -> save announcement: persists to Mongo + syncs to Shopify Shop Metafield
 *   GET  /api/announcement/history   -> last 25 announcements (audit log)
 *   GET  /api/health                 -> health check
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const announcementRoutes = require('./routes/announcement');

const app = express();
app.use(cors({ origin: (process.env.CORS_ORIGINS || '*').split(','), credentials: true }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'shopify-announcement', ts: new Date().toISOString() }));
app.use('/api/announcement', announcementRoutes);

const PORT = process.env.PORT || 5000;
const MONGO_URL = process.env.MONGO_URL;
const DB_NAME = process.env.DB_NAME || 'shopify_announcement';

if (!MONGO_URL) {
  console.error('MONGO_URL is required');
  process.exit(1);
}

mongoose
  .connect(MONGO_URL, { dbName: DB_NAME })
  .then(() => {
    console.log(`[mongo] connected -> ${DB_NAME}`);
    app.listen(PORT, '0.0.0.0', () => console.log(`[server] listening on :${PORT}`));
  })
  .catch((err) => {
    console.error('[mongo] connection error', err);
    process.exit(1);
  });
