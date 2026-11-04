const asyncHandler = require('../lib/async-handler');
const { ok, created, paginated } = require('../lib/http-response');
const AppError = require('../lib/app-error');
const { parsePagination } = require('../lib/pagination');
const userService = require('../services/user.service');

const list = asyncHandler(async (req, res) => {
  const pagination = parsePagination(req.query);
  const { users, pagination: meta } = await userService.list(
    req.auth.tenantId,
    pagination
  );
  paginated(res, users, meta);
});

const getById = asyncHandler(async (req, res) => {
  const user = await userService.getById(req.auth.tenantId, req.params.id);
  ok(res, user);
});

const create = asyncHandler(async (req, res) => {
  const user = await userService.create(req.auth.tenantId, req.body);
  created(res, user);
});

const update = asyncHandler(async () => {
  throw AppError.notImplemented('User update is not implemented yet');
});

module.exports = { list, getById, create, update };
