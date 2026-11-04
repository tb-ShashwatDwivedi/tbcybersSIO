import { useMemo } from 'react';
import {
  useFetchData,
  useSharedUser,
  readStoredUserProfile,
  userProfileHasTbsiem,
} from '@tb/cybersio-platform-shared';
import { API } from '../components/api/main';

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
  const { userProfile } = useSharedUser();
  const profile = userProfile ?? readStoredUserProfile();

  const hasSiemFromProfile = useMemo(
    () => userProfileHasTbsiem(profile),
    [profile],
  );

  const licensesUrl = hasSiemFromProfile ? null : API.GET_ALL_LICENSES;
  const { data, loading: licenseFetchLoading } = useFetchData(licensesUrl, [
    hasSiemFromProfile,
  ]);

  const hasSiemFromLicense = useMemo(() => {
    try {
      const licenses = Array.isArray(data?.licenses) ? data.licenses : [];
      return licensesIncludeSiem(licenses);
    } catch {
      return false;
    }
  }, [data]);

  const hasSiemLicense = hasSiemFromProfile || hasSiemFromLicense;
  const loading = hasSiemFromProfile ? false : licenseFetchLoading;

  return { hasSiemLicense, loading, hasSiemFromProfile };
}
