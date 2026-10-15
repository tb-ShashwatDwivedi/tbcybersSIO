import React from 'react';
import {
  useSharedUser as useUser,
  Loader,
  NotFound,
  normalizeRoleNames,
  hasAnyPermission,
  getEffectivePermissions,
} from '@tb/cybersio-platform-shared';

function ProtectedRoutes({ allowedRoles = [], allowedPermissions = [], children }) {
  const { user_info, user, loading } = useUser();
  const userRoles = normalizeRoleNames(user_info?.roles || user?.roles || []);
  const userPermissions = getEffectivePermissions(user || user_info);

  const hasRoleAccess = allowedRoles.some((role) => userRoles.includes(role));
  const hasPermissionAccess = allowedPermissions.length
    ? hasAnyPermission(userPermissions, allowedPermissions)
    : false;
  const hasAccess = hasRoleAccess || hasPermissionAccess;

  if (loading) {
    return <Loader />;
  }

  return hasAccess ? children : <NotFound />;
}

export default ProtectedRoutes;
