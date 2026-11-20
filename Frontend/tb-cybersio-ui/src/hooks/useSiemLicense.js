import { useEffect, useMemo, useState } from 'react';
import {
  useFetchData,
  useSharedUser,
  readStoredUserProfile,
  userProfileHasTbsiem,
  getLicenseAdminApi,
  resolveLicenseTenantId,
  unwrapLicenseEnvelope,
  withLicenseTenantQuery,
} from '@tb/cybersio-platform-shared';

const TBSIEM_PRODUCT_ID = 1;

function isActiveSiemLicense(lic) {
  const status = String(lic?.status || '').trim().toLowerCase();
  if (status !== 'active') return false;
  const name = String(lic?.product_name || '').trim().toUpperCase();
  return Number(lic?.product_id) === TBSIEM_PRODUCT_ID || name === 'TBSIEM';
}

function licensesIncludeSiem(licenses) {
  return (licenses ?? []).some(isActiveSiemLicense);
}

export function useSiemLicense() {
  const { userProfile, user, user_info } = useSharedUser();
  const licenseTenantId = resolveLicenseTenantId(user, user_info);
  const profile = userProfile ?? readStoredUserProfile();

  const hasSiemFromProfile = useMemo(
    () => userProfileHasTbsiem(profile),
    [profile],
  );

  const [licensesUrl, setLicensesUrl] = useState(null);
  useEffect(() => {
    if (hasSiemFromProfile) {
      setLicensesUrl(null);
      return;
    }
    getLicenseAdminApi()
      .then((api) => {
        const path = api.GET_ALL_LICENSES;
        setLicensesUrl(
          path
            ? withLicenseTenantQuery(path, licenseTenantId, { method: 'GET' })
            : null,
        );
      })
      .catch(() => setLicensesUrl(null));
  }, [hasSiemFromProfile, licenseTenantId]);

  const { data, loading: licenseFetchLoading } = useFetchData(licensesUrl, [
    hasSiemFromProfile,
    licensesUrl,
  ]);

  const hasSiemFromLicense = useMemo(() => {
    try {
      const body = unwrapLicenseEnvelope(data);
      const licenses = Array.isArray(body?.licenses) ? body.licenses : [];
      return licensesIncludeSiem(licenses);
    } catch {
      return false;
    }
  }, [data]);

  const hasSiemLicense = hasSiemFromProfile || hasSiemFromLicense;
  const loading = hasSiemFromProfile ? false : licenseFetchLoading;

  return { hasSiemLicense, loading, hasSiemFromProfile };
}
