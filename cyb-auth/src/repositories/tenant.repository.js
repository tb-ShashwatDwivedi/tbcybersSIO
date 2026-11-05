const { query } = require('../database/query');
const Q = require('../queries/tenants');

async function findById(id) {
  const { rows } = await query(Q.FIND_BY_ID, [id]);
  return rows[0] || null;
}

async function findBySlug(slug) {
  const { rows } = await query(Q.FIND_BY_SLUG, [slug]);
  return rows[0] || null;
}

module.exports = { findById, findBySlug };
