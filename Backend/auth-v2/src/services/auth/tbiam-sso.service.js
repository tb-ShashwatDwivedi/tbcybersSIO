import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from '../../lib/app-error.js';
import { parseEmailForAuth } from '../../lib/email.js';
import * as tenantRepo from '../../repositories/tenant.repository.js';
import * as userRepo from '../../repositories/user.repository.js';
import * as roleRepo from '../../repositories/role.repository.js';
import * as oidcRepo from '../../repositories/oidc-external-identity.repository.js';
import { issueAuthTokens } from './session-issue.js';

const TBIAM_PRODUCT = 'tbiam';

function requiredString(body, field) {
  const value = body?.[field];
  if (typeof value !== 'string' || !value.trim()) {
    throw new ValidationError(`${field} is required`);
  }
  return value.trim();
}

function roleNames(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new ValidationError('roles must be an array');
  return [...new Set(raw.map((name) => String(name).trim()).filter(Boolean))];
}

async function resolveTenant(realm) {
  const providers = await oidcRepo.findEnabledByRealm(realm);
  if (providers.length === 0) {
    throw new NotFoundError('No oidc provider for realm');
  }
  if (providers.length > 1) {
    throw new ConflictError('Multiple oidc providers for realm');
  }
  const tenant = await tenantRepo.findById(providers[0].tenant_id);
  if (!tenant || tenant.status !== 'active') {
    throw new UnauthorizedError('Tenant is not active');
  }
  return { provider: providers[0], tenant };
}

function assertCanLogin(user) {
  if (user.status === 'locked' || user.status === 'suspended') {
    throw new UnauthorizedError('User is not active');
  }
}

async function saveProfile(tenantId, userId, profile, status) {
  try {
    return await userRepo.updateUser(tenantId, userId, {
      username: profile.username,
      email: profile.email,
      displayName: profile.displayName,
      status,
    });
  } catch (err) {
    if (err.code === '23505') throw new ConflictError('Username or email already exists');
    throw err;
  }
}

async function ensureUser(tenant, identity, profile) {
  if (identity) {
    const user = await userRepo.findById(tenant.id, identity.user_id);
    if (!user) throw new UnauthorizedError('User is not active');
    assertCanLogin(user);
    return saveProfile(
      tenant.id,
      user.id,
      profile,
      user.status === 'inactive' ? 'active' : user.status
    );
  }

  const emailOwner = await userRepo.findByEmail(profile.email);
  if (emailOwner) {
    if (emailOwner.tenant_id !== tenant.id) {
      throw new ConflictError('Email already registered to another tenant');
    }
    assertCanLogin(emailOwner);
    // Keep identity_source so an existing LDAP or local login still matches this row.
    if (emailOwner.identity_source === 'oidc') {
      return saveProfile(
        tenant.id,
        emailOwner.id,
        profile,
        emailOwner.status === 'inactive' ? 'active' : emailOwner.status
      );
    }
    if (emailOwner.status === 'inactive') {
      return saveProfile(
        tenant.id,
        emailOwner.id,
        { ...profile, username: emailOwner.username, email: emailOwner.email },
        'active'
      );
    }
    return emailOwner;
  }

  const usernameTaken = await userRepo.findByUsername(tenant.id, profile.username);
  if (usernameTaken) {
    throw new ConflictError('Username already exists in this tenant');
  }

  try {
    return await userRepo.createUser(tenant.id, {
      username: profile.username,
      email: profile.email,
      displayName: profile.displayName,
      status: 'active',
      identitySource: 'oidc',
    });
  } catch (err) {
    if (err.code === '23505') {
      throw new ConflictError('Username or email already exists');
    }
    throw err;
  }
}

async function ensureRole(tenantId, productId, name, permissionIds) {
  let role = await roleRepo.findByName(tenantId, name, productId);
  if (!role) {
    try {
      role = await roleRepo.createRole(tenantId, {
        productId,
        name,
        description: `tbIAM role ${name}`,
        status: 'active',
      });
    } catch (err) {
      if (err.code !== '23505') throw err;
      role = await roleRepo.findByName(tenantId, name, productId);
    }
  }
  if (!role) throw new ConflictError('Role could not be created');
  await oidcRepo.attachPermissions(role.id, permissionIds);
  return role;
}

/**
 * Gateway-verified tbIAM identity. Does not call tbIAM or link LDAP users.
 */
export async function tbiamSsoLogin(body, req) {
  const username = requiredString(body, 'username').toLowerCase();
  const email = parseEmailForAuth(requiredString(body, 'email'));
  if (!email) throw new ValidationError('email is invalid');
  const externalSubject = requiredString(body, 'externalSubject');
  const realm = requiredString(body, 'realm');
  const displayName = typeof body?.displayName === 'string' && body.displayName.trim()
    ? body.displayName.trim()
    : username;
  const roles = roleNames(body?.roles);

  const { provider, tenant } = await resolveTenant(realm);
  const identity = await oidcRepo.findByProviderSubject(provider.id, externalSubject);
  const user = await ensureUser(tenant, identity, {
    username,
    email,
    displayName,
  });

  await oidcRepo.upsertOidcIdentity({
    userId: user.id,
    providerId: provider.id,
    externalSubject,
    externalUsername: username,
    externalEmail: email,
  });

  if (roles.length) {
    const productId = await oidcRepo.findProductIdByCode(TBIAM_PRODUCT);
    if (!productId) throw new NotFoundError('tbiam product is missing');
    const permissionIds = await oidcRepo.listEnabledPermissionIds(productId);
    for (const name of roles) {
      const role = await ensureRole(tenant.id, productId, name, permissionIds);
      await roleRepo.assignUserRole(user.id, role.id, null);
    }
  }

  return issueAuthTokens({
    user,
    tenant,
    req,
    authProviderType: 'oidc',
  });
}
