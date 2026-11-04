const asyncHandler = require('../lib/async-handler');
const { ok } = require('../lib/http-response');
const { parsePagination } = require('../lib/pagination');
const permissionService = require('../services/permission.service');

const listProducts = asyncHandler(async (req, res) => {
  const products = await permissionService.listProducts();
  ok(res, products);
});

const list = asyncHandler(async (req, res) => {
  const pagination = parsePagination(req.query);
  const permissions = await permissionService.listPermissions(pagination);
  ok(res, permissions);
});

module.exports = { listProducts, list };
