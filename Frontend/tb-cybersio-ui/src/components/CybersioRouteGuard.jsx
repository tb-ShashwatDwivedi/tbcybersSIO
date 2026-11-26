import React from 'react';
import { Navigate } from 'react-router-dom';
import { useSharedUser as useUser, useAppConfig, Loader, NotFound } from '@tb/cybersio-platform-shared';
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
  useLegacyRBAC = false,
  userProfile: userProfileProp,
}) {
  const { user, user_info, userProfile, loading } = useUser();
  const sessionUser = user || user_info;
  const profile = userProfileProp || userProfile;
  const roles = getEffectiveRoles(profile, user_info, sessionUser);
  const opts = { hasAiSoc, hasSiemLicense, useLegacyRBAC, userProfile: profile };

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
