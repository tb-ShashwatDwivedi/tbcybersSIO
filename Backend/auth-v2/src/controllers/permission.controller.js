import * as permissionService from '../services/permission.service.js';
import { sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const { items, total } = await permissionService.listPermissions({
    // ...pagination,
    productCode: req.query.product,
    search: req.query.search,
  });
  return sendPaginatedSuccess(res, {
    items,
    total,
    // page: pagination.page,   // removed pagination as prashant wants all at once
    // limit: pagination.limit,
    // searchQuery: req.query.search,
  });
}
