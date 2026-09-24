/** Normalized list API shape for controllers. */
function listResult(items, total) {
  const list = Array.isArray(items) ? items : [];
  const n = Number(total);
  return {
    items: list,
    total: Number.isFinite(n) && n >= 0 ? n : list.length,
  };
}

module.exports = { listResult };
