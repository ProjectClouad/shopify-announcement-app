const express = require('express');
const Announcement = require('../models/Announcement');
const { upsertAnnouncementMetafield } = require('../services/shopify');

const router = express.Router();

// GET /api/announcement -> latest announcement
router.get('/', async (_req, res) => {
  const latest = await Announcement.findOne().sort({ createdAt: -1 }).lean();
  res.json({ announcement: latest });
});

// GET /api/announcement/history -> last 25
router.get('/history', async (_req, res) => {
  const items = await Announcement.find().sort({ createdAt: -1 }).limit(25).lean();
  res.json({ items });
});

// POST /api/announcement  body: { text }
router.post('/', async (req, res) => {
  const text = String(req.body?.text ?? '').trim();
  if (!text) return res.status(400).json({ error: 'text is required' });
  if (text.length > 500) return res.status(400).json({ error: 'text too long (max 500)' });

  // 1. persist (audit log)
  const doc = await Announcement.create({ text });

  // 2. sync to Shopify metafield
  try {
    const sync = await upsertAnnouncementMetafield(text);
    doc.syncedToShopify = !!sync.ok;
    doc.metafieldId = sync.metafieldId || null;
    doc.shop = sync.shop || null;
    doc.syncError = sync.skipped ? sync.reason : null;
    await doc.save();
    return res.json({ announcement: doc, sync });
  } catch (err) {
    doc.syncedToShopify = false;
    doc.syncError = err.message || String(err);
    await doc.save();
    return res.status(502).json({ announcement: doc, error: 'Shopify sync failed', details: doc.syncError });
  }
});

module.exports = router;
