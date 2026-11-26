import {
  resolveProviderById,
  resolveProviderByLoginDomain,
  isLdapEnabled,
} from '../../config/ldap-registry.js';
import { authenticateDirect } from '../../lib/ldap/authenticate-direct.js';
import { UnauthorizedError, ValidationError, ConflictError, AppError } from '../../lib/app-error.js';
import { parseEmailForAuth } from '../../lib/email.js';
import * as tenantRepo from '../../repositories/tenant.repository.js';
import * as userRepo from '../../repositories/user.repository.js';
import * as externalIdentityRepo from '../../repositories/external-identity.repository.js';
import * as authProviderRepo from '../../repositories/auth-provider.repository.js';
import * as roleRepo from '../../repositories/role.repository.js';
import * as permissionRepo from '../../repositories/permission.repository.js';
import { CYBERSIO_PRODUCT_CODE } from '../../config/constants.js';
import * as sessionRepo from '../../repositories/session.repository.js';
import { recordAudit } from '../audit.service.js';
import { issueAuthTokens } from './session-issue.js';
import * as tbpamFacade from '../integrations/tbpam/tbpam.facade.js';
import { logger } from '../../logger/logger.js';

const FORBIDDEN_DEFAULT_ROLES = new Set(['SUPER_ADMIN']);

function parseUsernameAndDomain(body) {
  const { username, password, loginDomain, providerId, ldapProviderId } = body ?? {};
  const resolvedProviderId = providerId ?? ldapProviderId;
  if (!username || !password) {
    throw new ValidationError('username and password are required');
  }

  let userPart = String(username).trim();
  let domain = loginDomain ? String(loginDomain).trim().toLowerCase() : null;

  if (userPart.includes('@') && !domain) {
    const at = userPart.lastIndexOf('@');
    domain = userPart.slice(at + 1).toLowerCase();
    userPart = userPart.slice(0, at);
  }

  if (!userPart) {
    throw new ValidationError('username is invalid');
  }

  return {
    username: userPart,
    password: String(password),
    loginDomain: domain,
    providerId: resolvedProviderId ? String(resolvedProviderId).trim() : null,
  };
}

function resolveProvider({ loginDomain, providerId }) {
  if (!isLdapEnabled()) {
    throw new AppError('LDAP authentication is not configured', 503, 'LDAP_DISABLED');
  }

  if (providerId) {
    const byId = resolveProviderById(providerId);
    if (!byId) {
      throw new ValidationError('Unknown LDAP provider');
    }
    if (loginDomain && !byId.loginDomains.includes(loginDomain)) {
      throw new ValidationError('loginDomain does not match provider');
    }
    return byId;
  }

  if (!loginDomain) {
    throw new ValidationError('loginDomain or providerId is required');
  }

  const byDomain = resolveProviderByLoginDomain(loginDomain);
  if (!byDomain) {
    throw new ValidationError('No LDAP provider for loginDomain');
  }
  return byDomain;
}

function deriveEmail(ldapUser, provider, username) {
  if (ldapUser.email) {
    const normalized = parseEmailForAuth(ldapUser.email);
    if (normalized) return normalized;
  }
  const domain = provider.emailDomain || provider.loginDomains[0];
  if (!domain) {
    throw new ValidationError('Cannot derive email for LDAP user');
  }
  const candidate = parseEmailForAuth(`${username}@${domain}`);
  if (!candidate) {
    throw new ValidationError('Cannot derive email for LDAP user');
  }
  return candidate;
}

async function ensureDefaultRole(tenantId, userId, roleName, req) {
  if (!roleName) return;
  if (FORBIDDEN_DEFAULT_ROLES.has(roleName)) {
    logger.warn('Refusing LDAP default role with elevated name', { roleName });
    return;
  }
  const iamProduct = await permissionRepo.findProductByCode(CYBERSIO_PRODUCT_CODE);
  const role = await roleRepo.findByName(tenantId, roleName, iamProduct?.id);
  if (!role || role.status !== 'active') {
    logger.warn('LDAP default role not found', { tenantId, roleName });
    return;
  }
  await roleRepo.assignUserRole(userId, role.id, null);
  await recordAudit({
    tenantId,
    eventType: 'USER_ROLE_ASSIGNED',
    targetUserId: userId,
    targetRoleId: role.id,
    resourceCode: 'ldap',
    actionCode: 'ldap_default_role',
  }, req);
}

/**
 * LDAP/AD login with JIT provision into tenant from provider config.
 */
export async function ldapLogin(body, req) {
  const parsed = parseUsernameAndDomain(body);
  const provider = resolveProvider(parsed);

  const tenant = await tenantRepo.findById(provider.tenantId);
  if (!tenant || tenant.status !== 'active') {
    throw new UnauthorizedError('Invalid credentials');
  }

  const dbProvider = await authProviderRepo.findByConfigKey(provider.id);
  if (!dbProvider || !dbProvider.is_enabled) {
    throw new AppError('LDAP provider is not available', 503, 'LDAP_DISABLED');
  }
  if (dbProvider.tenant_id !== provider.tenantId) {
    throw new AppError('LDAP provider tenant mismatch', 500, 'LDAP_CONFIG_ERROR');
  }

  let ldapUser;
  try {
    ldapUser = await authenticateDirect(provider, parsed.username, parsed.password);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      await recordAudit({
        tenantId: tenant.id,
        eventType: 'LDAP_AUTHENTICATION_FAILURE',
        reason: 'LDAP bind failed',
        resourceCode: 'ldap',
        actionCode: 'ldap_login',
      }, req);
    }
    throw err;
  }

  if (ldapUser.disabled) {
    const existing = await externalIdentityRepo.findByProviderSubject(
      dbProvider.id,
      ldapUser.externalSubject
    );
    if (existing) {
      await externalIdentityRepo.markExternalStatus(existing.id, 'disabled');
      await userRepo.updateUser(tenant.id, existing.user_id, { status: 'inactive' });
      await sessionRepo.revokeAllActiveSessionsForUser(existing.user_id, 'ldap_account_disabled');
    }
    await recordAudit({
      tenantId: tenant.id,
      eventType: 'LDAP_AUTHENTICATION_FAILURE',
      actorUserId: existing?.user_id,
      reason: 'LDAP account disabled',
      resourceCode: 'ldap',
      actionCode: 'ldap_login',
    }, req);
    throw new UnauthorizedError('Invalid credentials');
  }

  const email = deriveEmail(ldapUser, provider, parsed.username);
  const localUsername = ldapUser.username || parsed.username;

  let identity = await externalIdentityRepo.findByProviderSubject(
    dbProvider.id,
    ldapUser.externalSubject
  );

  let user;
  let isNew = false;

  if (identity) {
    user = await userRepo.findById(tenant.id, identity.user_id);
    if (!user) {
      throw new UnauthorizedError('Invalid credentials');
    }
    if (user.status === 'suspended' || user.status === 'locked') {
      await recordAudit({
        tenantId: tenant.id,
        eventType: 'LDAP_AUTHENTICATION_FAILURE',
        actorUserId: user.id,
        reason: `Local account ${user.status}`,
        resourceCode: 'ldap',
        actionCode: 'ldap_login',
      }, req);
      throw new UnauthorizedError('Invalid credentials');
    }
    if (user.status === 'inactive') {
      user = await userRepo.updateUser(tenant.id, user.id, {
        status: 'active',
        displayName: ldapUser.displayName,
        email,
        username: localUsername,
      });
    } else {
      user = await userRepo.updateUser(tenant.id, user.id, {
        displayName: ldapUser.displayName,
        email,
        username: localUsername,
      });
    }
  } else {
    const emailOwner = await userRepo.findByEmail(email);
    if (emailOwner && emailOwner.tenant_id !== tenant.id) {
      throw new ConflictError('Email already registered to another tenant');
    }
    if (emailOwner && emailOwner.identity_source !== 'ldap') {
      throw new ConflictError('Email already registered to a local account');
    }
    if (emailOwner && emailOwner.tenant_id === tenant.id) {
      user = emailOwner;
    } else {
      const usernameTaken = await userRepo.findByUsername(tenant.id, localUsername);
      if (usernameTaken) {
        throw new ConflictError('Username already exists in this tenant');
      }
      try {
        user = await userRepo.createUser(tenant.id, {
          username: localUsername,
          email,
          displayName: ldapUser.displayName,
          status: 'active',
          identitySource: 'ldap',
        });
        isNew = true;
      } catch (err) {
        if (err.code === '23505') {
          throw new ConflictError('Username or email already exists');
        }
        throw err;
      }
    }
  }

  await externalIdentityRepo.upsertLdapIdentity({
    userId: user.id,
    providerId: dbProvider.id,
    externalSubject: ldapUser.externalSubject,
    externalUsername: localUsername,
    externalEmail: email,
    externalDn: ldapUser.dn,
    externalStatus: 'active',
    externalGroups: ldapUser.groups,
    externalAttributes: ldapUser.attributes,
  });

  if (isNew) {
    await recordAudit({
      tenantId: tenant.id,
      eventType: 'LDAP_USER_PROVISIONED',
      actorUserId: user.id,
      targetUserId: user.id,
      resourceCode: 'ldap',
      actionCode: 'ldap_login',
      reason: `provider=${provider.id}`,
    }, req);
    await ensureDefaultRole(tenant.id, user.id, provider.defaultRoleName, req);
  }

  const tokens = await issueAuthTokens({
    user,
    tenant,
    req,
    authProviderType: 'ldap',
  });
  const guacTotp = body?.guacTotp ?? body?.['guac-totp'];
  const pam = await tbpamFacade.enrichLoginSession({
    tenant,
    user,
    password: parsed.password,
    guacTotp,
    req,
  });
  return { ...tokens, ...pam };
}
