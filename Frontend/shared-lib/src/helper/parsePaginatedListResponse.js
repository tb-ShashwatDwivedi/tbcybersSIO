/**
 * Normalizes list API responses (auth-v2 paginated, { success, data: { items } }, plain arrays).
 */
export function parsePaginatedListResponse(response, requestedLimit = null) {
  const body = response?.data;
  let items = [];
  let pagination = body?.pagination ?? null;

  if (body?.success === true && body?.data != null) {
    const inner = body.data;
    if (Array.isArray(inner?.items)) {
      items = inner.items;
      pagination = inner.pagination ?? pagination;
    } else if (Array.isArray(inner)) {
      items = inner;
    } else if (Array.isArray(inner?.data)) {
      items = inner.data;
      pagination = inner.pagination ?? pagination;
    }
  } else if (Array.isArray(body?.data)) {
    items = body.data;
  } else if (Array.isArray(body?.items)) {
    items = body.items;
  } else if (Array.isArray(body)) {
    items = body;
  }

  const total =
    pagination?.total ??
    body?.totalCount ??
    body?.total ??
    items.length;

  const limit =
    pagination?.limit ??
    (requestedLimit != null ? Number(requestedLimit) : null) ??
    items.length;
  const page = pagination?.page ?? 0;
  const totalPages =
    pagination?.totalPages ??
    (limit > 0 ? Math.ceil(total / limit) : total > 0 ? 1 : 0);

  let hasMore = totalPages > 0 ? page + 1 < totalPages : false;
  if (
    !hasMore &&
    requestedLimit != null &&
    body?.totalCount != null &&
    Number.isFinite(Number(body.totalCount))
  ) {
    hasMore = (page + 1) * requestedLimit < Number(body.totalCount);
  }

  return { items, pagination, total, page, limit, totalPages, hasMore };
}

export function mapListItemToOption(item, optionLabel, optionValue) {
  const value = item?.[optionValue] ?? item?.id ?? item?.value;
  if (value == null || value === "") return null;
  const label =
    item?.[optionLabel] ??
    item?.display_name ??
    item?.name ??
    item?.username ??
    item?.email ??
    String(value);
  return { label, value };
}
