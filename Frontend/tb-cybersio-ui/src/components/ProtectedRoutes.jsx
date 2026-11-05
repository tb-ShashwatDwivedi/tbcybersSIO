import React from 'react';
import { useSharedUser as useUser, Loader, NotFound } from '@tb/cybersio-platform-shared';
import { getEffectiveRoles, isLegacyCybersioSuperAdmin } from '../rbac/cybersioAccess';

function ProtectedRoutes({ children }) {
  const { user, user_info, userProfile, loading } = useUser();
  const sessionUser = user || user_info;
  const roles = getEffectiveRoles(userProfile, user_info, sessionUser);
  const hasAccess = isLegacyCybersioSuperAdmin(sessionUser, roles);

  if (loading) {
    return <Loader />;
  }
  return hasAccess ? children : <NotFound />;
}

export default ProtectedRoutes;
