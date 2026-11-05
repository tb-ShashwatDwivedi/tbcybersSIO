import React from 'react';
import { Navigate } from 'react-router-dom';
import { useSharedUser as useUser, Loader, NotFound } from '@tb/cybersio-platform-shared';
import {
  canAccessCybersioRoute,
  getEffectiveRoles,
  getFirstAllowedCybersioPath,
} from '../rbac/cybersioAccess';

export default function CybersioRouteGuard({
  path,
  children,
  hasAiSoc = true,
  hasSiemLicense = false,
}) {
  const { user, user_info, userProfile, loading } = useUser();
  const sessionUser = user || user_info;
  const roles = getEffectiveRoles(userProfile, user_info, sessionUser);
  const opts = { hasAiSoc, hasSiemLicense };

  if (loading) {
    return <Loader />;
  }

  if (!canAccessCybersioRoute(path, sessionUser, roles, opts)) {
    const fallback = getFirstAllowedCybersioPath(sessionUser, roles, opts);
    if (fallback && fallback !== path) {
      return <Navigate to={fallback} replace />;
    }
    return <NotFound />;
  }

  return children;
}
