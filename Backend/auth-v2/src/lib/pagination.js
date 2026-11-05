export function extractPaginatedRows(rows) {
  const total = rows.length > 0 ? Number(rows[0].total_count) : 0;
  const items = rows.map(({ total_count, ...rest }) => rest);
  return { items, total };
}

export function buildPaginationMeta({ total, page, limit, searchQuery = '' }) {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const pageStart = total === 0 ? 0 : page * limit;

  return {
    page,
    limit,
    total,
    totalPages,
    hasSearch: Boolean(searchQuery),
    searchQuery: searchQuery || '',
    pageStart,
    pageEnd: pageStart,
  };
}

export function buildPaginatedPayload({ items, total, page, limit, searchQuery = '' }) {
  const pagination = buildPaginationMeta({ total, page, limit, searchQuery });
  pagination.pageEnd = pagination.pageStart + items.length;

  return {
    status: 200,
    totalCount: total,
    data: items,
    pagination,
    message: 'Fetched data successfully',
  };
}
