import { parsePagination } from '../lib/http-response.js';
import { buildPaginatedPayload, extractPaginatedRows } from '../lib/pagination.js';

describe('parsePagination', () => {
  test('caps limit at 100', () => {
    const result = parsePagination({ limit: '500', page: '0' });
    expect(result.limit).toBe(100);
    expect(result.page).toBe(0);
    expect(result.offset).toBe(0);
  });

  test('calculates offset from page and limit', () => {
    const result = parsePagination({ page: '2', limit: '15' });
    expect(result.page).toBe(2);
    expect(result.limit).toBe(15);
    expect(result.offset).toBe(30);
  });

  test('defaults to page 0 when page is omitted', () => {
    const result = parsePagination({ limit: '20' });
    expect(result.page).toBe(0);
    expect(result.offset).toBe(0);
  });
});

describe('pagination payload', () => {
  test('builds response matching list API contract', () => {
    const rows = [
      { id: '1', name: 'A', total_count: 42 },
      { id: '2', name: 'B', total_count: 42 },
    ];
    const { items, total } = extractPaginatedRows(rows);
    const payload = buildPaginatedPayload({
      items,
      total,
      page: 0,
      limit: 15,
      searchQuery: 'admin',
    });

    expect(payload).toEqual({
      status: 200,
      totalCount: 42,
      data: [{ id: '1', name: 'A' }, { id: '2', name: 'B' }],
      pagination: {
        page: 0,
        limit: 15,
        total: 42,
        totalPages: 3,
        hasSearch: true,
        searchQuery: 'admin',
        pageStart: 0,
        pageEnd: 2,
      },
      message: 'Fetched data successfully',
    });
  });
});
