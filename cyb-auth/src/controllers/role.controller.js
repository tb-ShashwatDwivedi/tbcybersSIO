const asyncHandler = require('../lib/async-handler');
const { ok, created } = require('../lib/http-response');
const { parsePagination } = require('../lib/pagination');
const roleService = require('../services/role.service');

const list = asyncHandler(async (req, res) => {
  const pagination = parsePagination(req.query);
  const roles = await roleService.list(req.auth.tenantId, pagination);
  ok(res, roles);
});

const create = asyncHandler(async (req, res) => {
  const role = await roleService.create(req.auth.tenantId, req.body);
  created(res, role);
});

const update = asyncHandler(async (req, res) => {
  const role = await roleService.update(req.auth.tenantId, req.params.id, req.body);
  ok(res, role);
});

const assignPermissions = asyncHandler(async (req, res) => {
  const data = await roleService.assignPermissions(
    req.auth.tenantId,
    req.params.id,
    req.body.permissionIds,
    req.auth.userId
  );
  ok(res, data);
});

const assignToUser = asyncHandler(async (req, res) => {
  const data = await roleService.assignToUser(
    req.auth.tenantId,
    req.params.id,
    req.body.roleId,
    req.auth.userId
  );
  ok(res, data);
});

module.exports = { list, create, update, assignPermissions, assignToUser };
