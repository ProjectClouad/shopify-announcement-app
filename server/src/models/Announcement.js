const mongoose = require('mongoose');

const AnnouncementSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 500 },
    shop: { type: String, default: null },
    metafieldId: { type: String, default: null },
    syncedToShopify: { type: Boolean, default: false },
    syncError: { type: String, default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Announcement', AnnouncementSchema);
