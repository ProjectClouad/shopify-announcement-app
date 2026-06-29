/**
 * Shopify Admin API helper.
 * Uses the GraphQL Admin API to upsert a Shop Metafield holding the announcement text.
 *
 * Metafield identity:
 *   namespace: my_app
 *   key:       announcement
 *   type:      single_line_text_field
 *   ownerType: SHOP
 *
 * On the storefront the Theme App Extension reads:
 *   {{ shop.metafields.my_app.announcement }}
 */
const axios = require('axios');

const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || '2025-01';

function shopifyClient() {
  const shop = process.env.SHOPIFY_SHOP;
  const token = process.env.SHOPIFY_ADMIN_TOKEN;
  if (!shop || !token) return null;
  return axios.create({
    baseURL: `https://${shop}/admin/api/${SHOPIFY_API_VERSION}`,
    headers: {
      'X-Shopify-Access-Token': token,
      'Content-Type': 'application/json',
    },
    timeout: 15_000,
  });
}

async function getShopGid(client) {
  const q = `query { shop { id } }`;
  const { data } = await client.post('/graphql.json', { query: q });
  if (data.errors) throw new Error(JSON.stringify(data.errors));
  return data.data.shop.id;
}

async function upsertAnnouncementMetafield(text) {
  const client = shopifyClient();
  if (!client) {
    return { ok: false, skipped: true, reason: 'Shopify credentials not configured (SHOPIFY_SHOP / SHOPIFY_ADMIN_TOKEN missing).' };
  }
  const ownerId = await getShopGid(client);
  const mutation = `
    mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id namespace key value type ownerType }
        userErrors { field message code }
      }
    }
  `;
  const variables = {
    metafields: [
      {
        ownerId,
        namespace: 'my_app',
        key: 'announcement',
        type: 'single_line_text_field',
        value: String(text ?? ''),
      },
    ],
  };
  const { data } = await client.post('/graphql.json', { query: mutation, variables });
  if (data.errors) throw new Error(JSON.stringify(data.errors));
  const payload = data.data.metafieldsSet;
  if (payload.userErrors && payload.userErrors.length) {
    throw new Error(JSON.stringify(payload.userErrors));
  }
  const mf = payload.metafields[0];
  return { ok: true, metafieldId: mf.id, shop: process.env.SHOPIFY_SHOP };
}

module.exports = { upsertAnnouncementMetafield };
