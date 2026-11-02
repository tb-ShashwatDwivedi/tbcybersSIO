import { useMemo } from 'react';
import { useFetchData } from '@tb/cybersio-platform-shared';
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
  const licensesUrl = API.GET_ALL_LICENSES 
  const { data, loading } = useFetchData(licensesUrl,[]);

  const hasSiemLicense = useMemo(() => {
    const licenses = Array.isArray(data?.licenses) ? data.licenses : [];
    return licensesIncludeSiem(licenses);
  }, [data]);

  return { hasSiemLicense, loading };
}
