function parsePagination(query) {
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
  const offset = Math.max(Number(query.offset) || 0, 0);
  return { limit, offset };
}

function buildPaginationMeta({ limit, offset, total, count }) {
  return {
    limit,
    offset,
    total,
    count,
    hasMore: offset + count < total,
  };
}

module.exports = { parsePagination, buildPaginationMeta };
