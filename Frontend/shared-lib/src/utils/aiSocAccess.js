function normalizeProductKey(raw) {
  if (raw == null) return null;
  if (typeof raw === 'object') return null;
  const value = String(raw).trim().toLowerCase();
  if (!value || value === '[object object]') return null;
  return value.replace(/[\s_-]+/g, '');
}

export function isAiSocProductName(productName) {
  return normalizeProductKey(productName) === 'aisoc';
}

export function readStoredUserProfile() {
  try {
    const raw = localStorage.getItem('user_profile');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** True when login profile includes the AI SOC product in role assignments or products. */
export function userProfileHasAiSoc(userProfile) {
  if (!userProfile) return false;

  const fromRoles = (userProfile.role_assignments ?? []).some((assignment) => {
    if (assignment?.status && assignment.status !== 'active') return false;
    return (assignment?.role?.product ?? []).some((prod) =>
      isAiSocProductName(prod?.value ?? prod?.label),
    );
  });
  if (fromRoles) return true;

  return (userProfile.products ?? []).some((product) => {
    const raw = typeof product === 'string' ? product : product?.value ?? product?.label;
    return isAiSocProductName(raw);
  });
}

export function getCyberSioLandingPath(aiSocOnlyMode) {
  return aiSocOnlyMode ? '/cybersio/ai-soc' : '/cybersio';
}

export function getCyberSioLandingPathFromProfile(userProfile) {
  return getCyberSioLandingPath(userProfileHasAiSoc(userProfile));
}
