import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../lib/async-handler.js';
import { authenticate } from '../middleware/authenticate.js';
import { tryPermissionCatalogServiceKey } from '../middleware/permission-catalog-service-key.js';
import { requirePermission, requirePermissionAnyProduct } from '../middleware/require-permission.js';
import { attachScopedTenant } from '../middleware/tenant-context.js';
import { requireCatalogAdmin } from '../lib/product-catalog-admin.js';

import * as authController from '../controllers/auth.controller.js';
import * as tbiamSsoController from '../controllers/tbiam-sso.controller.js';
import * as userController from '../controllers/user.controller.js';
import * as roleController from '../controllers/role.controller.js';
import * as permissionController from '../controllers/permission.controller.js';
import * as groupController from '../controllers/group.controller.js';
import * as profileController from '../controllers/profile.controller.js';
import * as scopeController from '../controllers/scope.controller.js';
import * as policyController from '../controllers/policy.controller.js';
import * as passwordPolicyController from '../controllers/password-policy.controller.js';
import * as authorizationController from '../controllers/authorization.controller.js';
import * as auditController from '../controllers/audit.controller.js';
import * as dashboardController from '../controllers/dashboard.controller.js';
import * as tenantController from '../controllers/tenant.controller.js';
import * as notificationController from '../controllers/notification.controller.js';
import * as ldapController from '../controllers/ldap.controller.js';
import * as licenseController from '../controllers/license.controller.js';
import { requireSuperAdmin } from '../middleware/require-super-admin.js';
import { requireLicenseRead } from '../middleware/require-license-read.js';
import { requireSuperAdminOrServiceKey } from '../middleware/require-super-admin-or-service-key.js';
import { decryptTransportFields } from '../lib/password-transport.js';

const router = Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 });

router.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }));

router.post('/auth/login', authLimiter, decryptTransportFields(['email', 'username', 'password', 'guacTotp']), asyncHandler(authController.login));
router.post('/auth/sso/tbiam', authLimiter, asyncHandler(tbiamSsoController.tbiamSso));
router.get('/auth/ldap/providers', asyncHandler(authController.listPublicLdapProviders));
router.post('/auth/ldap/login', authLimiter, decryptTransportFields(['username', 'password', 'guacTotp']), asyncHandler(authController.ldapLogin));
router.post('/auth/otp/request', authLimiter, asyncHandler(authController.requestOtp));
router.post('/auth/otp/verify', authLimiter, asyncHandler(authController.verifyOtp));
router.post('/auth/refresh', authLimiter, asyncHandler(authController.refresh));
router.post(
  '/auth/password-reset/request',
  authLimiter,
  asyncHandler(authController.requestPasswordReset)
);
router.post(
  '/auth/password-reset/confirm',
  authLimiter,
  decryptTransportFields(['password', 'newPassword']),
  asyncHandler(authController.confirmPasswordReset)
);

router.use(tryPermissionCatalogServiceKey);
router.use(authenticate);
router.use(attachScopedTenant);

router.post('/auth/logout', asyncHandler(authController.logout));
router.get('/auth/me', asyncHandler(authController.me));

router.get('/users', requirePermissionAnyProduct('user' || 'users', 'read'), asyncHandler(userController.list));
router.get('/users/:id', requirePermissionAnyProduct('user' || 'users', 'read'), asyncHandler(userController.get));
router.post('/users', decryptTransportFields(['password']), requirePermissionAnyProduct('user' || 'users', 'create'), asyncHandler(userController.create));
router.patch('/users/:id', decryptTransportFields(['password']), requirePermissionAnyProduct('user' || 'users', 'update'), asyncHandler(userController.update));
router.delete('/users/:id', requirePermissionAnyProduct('user' || 'users', 'delete'), asyncHandler(userController.remove));

router.get('/roles', requirePermissionAnyProduct('role' || 'roles', 'read'), asyncHandler(roleController.list));
// Intent: register before /roles/:id — provision roles via permission_key[] with catalog service key (no bearer).
router.post(
  '/roles/by-permission-keys',
  requireSuperAdminOrServiceKey,
  asyncHandler(roleController.createWithPermissionKeys)
);
router.get('/roles/:id', requirePermissionAnyProduct('role' || 'roles', 'read'), asyncHandler(roleController.get));
router.post('/roles', requirePermissionAnyProduct('role' || 'roles', 'create'), asyncHandler(roleController.create));
router.patch('/roles/:id', requirePermissionAnyProduct('role' || 'roles', 'update'), asyncHandler(roleController.update));
router.delete('/roles/:id', requirePermissionAnyProduct('role' || 'roles', 'delete'), asyncHandler(roleController.remove));

router.get(
  '/permissions/meta/actions',
  requirePermission('permission', 'read'),
  asyncHandler(permissionController.listActions)
);
// Intent: product catalog meta for role/profile UIs — auth only, no permission.read gate
router.get('/permissions/meta/products', asyncHandler(permissionController.listProducts));
router.get('/permissions', requirePermissionAnyProduct('permission' || 'permissions', 'read'), asyncHandler(permissionController.list));
// Intent: static catalog upsert — register before /permissions/:id so `seed` is never parsed as an id
router.post(
  '/permissions/seed',
  requireSuperAdminOrServiceKey,
  asyncHandler(permissionController.seedCatalog)
);
router.get('/permissions/:id', requirePermissionAnyProduct('permission' || 'permissions', 'read'), asyncHandler(permissionController.get));
const createPermissionHandlers = [
  requireCatalogAdmin('permission' || 'permissions', 'create'),
  asyncHandler(permissionController.create),
];
const createPermissionsBulkHandlers = [
  requireCatalogAdmin('permission' || 'permissions', 'create'),
  asyncHandler(permissionController.createBulk),
];
router.post('/permissions/batch', ...createPermissionsBulkHandlers);
router.post('/permissions', ...createPermissionHandlers);
router.post('/permission', ...createPermissionHandlers);
router.patch(
  '/permissions/:id',
  requireCatalogAdmin('permission' || 'permissions', 'update'),
  asyncHandler(permissionController.update)
);
router.delete(
  '/permissions/:id',
  requireCatalogAdmin('permission' || 'permissions', 'delete'),
  asyncHandler(permissionController.remove)
);

router.get('/tenants', requirePermission('tenant', 'read'), asyncHandler(tenantController.list));
router.get('/tenants/:id', requirePermission('tenant', 'read'), asyncHandler(tenantController.get));
router.post('/tenants', requirePermission('tenant', 'create'), asyncHandler(tenantController.create));
router.patch('/tenants/:id', requirePermission('tenant', 'update'), asyncHandler(tenantController.update));
router.delete('/tenants/:id', requirePermission('tenant', 'delete'), asyncHandler(tenantController.remove));

router.get('/groups', requirePermission('group', 'read'), asyncHandler(groupController.list));
router.get('/groups/:id', requirePermission('group', 'read'), asyncHandler(groupController.get));
router.post('/groups', requirePermission('group', 'create'), asyncHandler(groupController.create));
router.patch('/groups/:id', requirePermission('group', 'update'), asyncHandler(groupController.update));
router.delete('/groups/:id', requirePermission('group', 'delete'), asyncHandler(groupController.remove));

router.get('/profiles', requirePermissionAnyProduct('profile' || 'profiles', 'read'), asyncHandler(profileController.list));
router.get('/profiles/:id', requirePermissionAnyProduct('profile' || 'profiles', 'read'), asyncHandler(profileController.get));
router.post('/profiles', requireCatalogAdmin('profile' || 'profiles', 'create'), asyncHandler(profileController.create));
router.patch('/profiles/:id', requireCatalogAdmin('profile' || 'profiles', 'update'), asyncHandler(profileController.update));
router.delete('/profiles/:id', requireCatalogAdmin('profile' || 'profiles', 'delete'), asyncHandler(profileController.remove));

router.get('/scopes', requirePermission('scope', 'read'), asyncHandler(scopeController.list));
router.get('/scopes/:id', requirePermission('scope', 'read'), asyncHandler(scopeController.get));
router.post('/scopes', requirePermission('scope', 'create'), asyncHandler(scopeController.create));
router.patch('/scopes/:id', requirePermission('scope', 'update'), asyncHandler(scopeController.update));
router.delete('/scopes/:id', requirePermission('scope', 'delete'), asyncHandler(scopeController.remove));

router.get('/policies', requirePermission('policy', 'read'), asyncHandler(policyController.list));
router.get(
  '/policies/password',
  requirePermission('policy', 'read'),
  asyncHandler(passwordPolicyController.getPasswordPolicy)
);
router.patch(
  '/policies/password',
  requirePermission('policy', 'update'),
  asyncHandler(passwordPolicyController.updatePasswordPolicy)
);
router.get('/policies/:id', requirePermission('policy', 'read'), asyncHandler(policyController.get));
router.post('/policies', requirePermission('policy', 'create'), asyncHandler(policyController.create));
router.patch('/policies/:id', requirePermission('policy', 'update'), asyncHandler(policyController.update));
router.delete('/policies/:id', requirePermission('policy', 'delete'), asyncHandler(policyController.remove));

router.post('/authorization/evaluate', requirePermission('authorization', 'read'), asyncHandler(authorizationController.evaluate));

router.get('/dashboard/kpis', requirePermission('dashboard', 'read'), asyncHandler(dashboardController.kpis));
router.get(
  '/dashboard/audit-logs',
  requirePermission('audit_log', 'read'),
  asyncHandler(dashboardController.auditLogs)
);

router.get(
  '/audit-logs/export',
  requirePermission('audit_log', 'export'),
  asyncHandler(auditController.exportLogs)
);
router.get('/audit-logs', requirePermission('audit_log', 'read'), asyncHandler(auditController.list));

router.get(
  '/ldap/providers',
  requirePermission('ldap', 'read'),
  asyncHandler(ldapController.listProviders)
);
router.get(
  '/ldap/providers/:id',
  requirePermission('ldap', 'read'),
  asyncHandler(ldapController.getProvider)
);
router.post(
  '/ldap/providers',
  requirePermission('ldap', 'create'),
  asyncHandler(ldapController.createProvider)
);
router.post(
  '/ldap/providers/test',
  requirePermission('ldap', 'create'),
  asyncHandler(ldapController.testConnectionDraft)
);
router.patch(
  '/ldap/providers/:id',
  requirePermission('ldap', 'update'),
  asyncHandler(ldapController.updateProvider)
);
router.delete(
  '/ldap/providers/:id',
  requirePermission('ldap', 'delete'),
  asyncHandler(ldapController.deleteProvider)
);
router.post(
  '/ldap/providers/:id/sync',
  requirePermission('ldap', 'update'),
  asyncHandler(ldapController.syncProvider)
);
router.post(
  '/ldap/providers/:id/test',
  requirePermission('ldap', 'update'),
  asyncHandler(ldapController.testConnectionProvider)
);

router.get(
  '/notifications/emailSetup',
  requirePermission('notification', 'read'),
  asyncHandler(notificationController.getEmailSetup)
);
router.post(
  '/notifications/emailSetup',
  requirePermission('notification', 'configure'),
  asyncHandler(notificationController.postEmailSetup)
);
router.post(
  '/notifications/emails',
  requirePermission('notification', 'send'),
  asyncHandler(notificationController.postEmail)
);
router.get(
  '/notifications/smsSetup',
  requirePermission('notification', 'read'),
  asyncHandler(notificationController.getSmsSetup)
);
router.post(
  '/notifications/smsSetup',
  requirePermission('notification', 'configure'),
  asyncHandler(notificationController.postSmsSetup)
);
router.post(
  '/notifications/sms',
  requirePermission('notification', 'send'),
  asyncHandler(notificationController.postSms)
);

const licenseSuperAdmin = [requireSuperAdmin];
const licenseRead = [requireLicenseRead];

router.get('/licenses/check', asyncHandler(licenseController.checkProduct));
router.get('/licenses/products', licenseRead, asyncHandler(licenseController.listProducts));
router.get('/licenses/platform', asyncHandler(licenseController.getPlatform));
router.post('/licenses/platform', licenseSuperAdmin, asyncHandler(licenseController.savePlatform));
router.get('/licenses/utilization', asyncHandler(licenseController.listLicenses));
router.get('/licenses/audit', licenseRead, asyncHandler(licenseController.audit));
router.get('/licenses/my', licenseRead, asyncHandler(licenseController.listMyLicenses));
router.get('/licenses', asyncHandler(licenseController.listLicenses));
router.post('/licenses/products', licenseSuperAdmin, asyncHandler(licenseController.createProductLicense));
router.post('/licenses/validate', licenseSuperAdmin, asyncHandler(licenseController.validate));
router.get('/licenses/:id', licenseRead, asyncHandler(licenseController.getLicense));
router.patch('/licenses/:id/activate', licenseSuperAdmin, asyncHandler(licenseController.activate));
router.patch('/licenses/:id/deactivate', licenseSuperAdmin, asyncHandler(licenseController.deactivate));
router.patch('/licenses/:id/renew', licenseSuperAdmin, asyncHandler(licenseController.renew));
router.patch('/licenses/:id/revoke', licenseSuperAdmin, asyncHandler(licenseController.revoke));
router.patch('/licenses/:id/expire', licenseSuperAdmin, asyncHandler(licenseController.expire));

export default router;
