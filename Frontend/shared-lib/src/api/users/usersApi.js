//home Page APIs
import axios from "axios";
import { TBXMS_BACKEND_IP } from "../../config/Config";
import { fetchConfig } from '../../config';
import { getBackendAPI } from '../../config/getBackendAPI';
import api from '../../helper/apiInterceptor';
import { encrypt_Password } from '../../services/commonServices';

const fetchConfiguration = async () => {
  try {
    const configData = await fetchConfig();
    if (!configData?.BACKEND_URL) {
      const backendUrl = await getBackendAPI();
      if (backendUrl) {
        configData.BACKEND_URL = backendUrl;
      }
    }
    return configData;
  } catch (error) {
    console.error("Failed to load config", error);
    const backendUrl = await getBackendAPI().catch(() => '');
    return backendUrl ? { BACKEND_URL: backendUrl } : {};
  }
};

const getLdapProvidersLegacy = async () => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  const res = await axios.get(`${backendUrl}/api/auth/ldap-providers`);
  return res.data;
};
// const URL = `${process.env.REACT_APP_XMSV2_API}`; 
const URL = TBXMS_BACKEND_IP

function sealFields(payload, names) {
  const next = { ...(payload || {}) };
  for (const name of names) {
    if (next[name] != null && String(next[name]) !== '') {
      next[name] = encrypt_Password(String(next[name]));
    }
  }
  return next;
}

const pamUserLogin = async (user_data, localIP) => {
  const configuration = await fetchConfiguration();
  localStorage.setItem('BACKEND_URL', configuration?.BACKEND_URL);
  if (user_data?.totpCode) {
    return axios.get(`${configuration?.BACKEND_URL}/v1/tbpam/getAuthToken?username=${user_data.username}&password=${user_data.password}&guac-totp=${user_data.totpCode}`, {
      withCredentials: true,
      headers: {
        "X-Forwarded-For": localIP
      },
    });
  }
  else { 
    return axios.get(`${configuration?.BACKEND_URL}/v1/tbpam/getAuthToken?username=${user_data.username}&password=${user_data.password}`, {
      withCredentials: true,
      headers: {
        "X-Forwarded-For": localIP
      },
    });

  }
};

const userLogin = async (user_data) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  localStorage.setItem('BACKEND_URL', backendUrl);
  localStorage.setItem('PAM_LUNA_URL', configuration?.TB_PAM_LUNA_URL || "");
  const useLegacy = configuration?.USE_LEGACY_RBAC === true;
  const useLdap =
    user_data?.useLdap === true || user_data?.useLdap === 'true';

  if (useLegacy) {
    const totpRaw =
      user_data?.['guac-totp'] ?? user_data?.guacTotp ?? user_data?.totpCode;
    const payload = sealFields({
      username: String(user_data.username || user_data.email || '').trim(),
      password: user_data.password,
      tenantSlug: user_data.tenantSlug || 'default',
      captcha: user_data.captcha,
      ...(user_data.captchaId ? { captchaId: user_data.captchaId } : {}),
      ...(useLdap
        ? {
            useLdap: true,
            ldapProviderId:
              user_data.ldapProviderId || user_data.providerId || undefined,
          }
        : {}),
      ...(totpRaw != null && String(totpRaw).trim() !== ''
        ? { 'guac-totp': String(totpRaw).trim() }
        : {}),
    }, ['username', 'password']);
    return axios.post(`${backendUrl}/api/auth/login`, payload, {
      withCredentials: true,
    });
  }

  if (useLdap) {
    const totpLdap =
      user_data?.['guac-totp'] ?? user_data?.guacTotp ?? user_data?.totpCode;
    return ldapUserLogin({
      username: user_data.username || user_data.email,
      password: user_data.password,
      providerId: user_data.ldapProviderId || user_data.providerId,
      loginDomain: user_data.loginDomain,
      ...(totpLdap != null && String(totpLdap).trim() !== ''
        ? { guacTotp: String(totpLdap).trim() }
        : {}),
    });
  }
  const totpRaw =
    user_data?.['guac-totp'] ?? user_data?.guacTotp ?? user_data?.totpCode;
  const loginBody = {
    email: user_data.email,
    username: user_data.username,
    password: user_data.password,
    ...(totpRaw != null && String(totpRaw).trim() !== ''
      ? { guacTotp: String(totpRaw).trim() }
      : {}),
  };
  return axios.post(
    `${backendUrl}/v2/api/auth/login`,
    sealFields(loginBody, ['email', 'username', 'password']),
    { withCredentials: true }
  );
};

const ldapUserLogin = async ({ username, password, providerId, loginDomain, guacTotp }) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  localStorage.setItem('BACKEND_URL', backendUrl);
  const payload = sealFields({
    username: String(username || '').trim(),
    password,
    providerId: providerId ? String(providerId).trim() : undefined,
    loginDomain: loginDomain ? String(loginDomain).trim() : undefined,
    ...(guacTotp != null && String(guacTotp).trim() !== ''
      ? { guacTotp: String(guacTotp).trim() }
      : {}),
  }, ['username', 'password']);
  return axios.post(`${backendUrl}/v2/api/auth/ldap/login`, payload, { withCredentials: true });
};

const requestEmailLoginOtp = async (payload) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  localStorage.setItem('BACKEND_URL', backendUrl);
  return axios.post(`${backendUrl}/v2/api/auth/otp/request`, payload, {
    withCredentials: true,
  });
};

const requestPasswordReset = async (payload) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  return axios.post(`${backendUrl}/v2/api/auth/password-reset/request`, payload, {
    withCredentials: true,
  });
};

const confirmPasswordReset = async (payload) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  return axios.post(`${backendUrl}/v2/api/auth/password-reset/confirm`, sealFields(payload, ['password', 'newPassword']), {
    withCredentials: true,
  });
};

const userLoginWithOtp = async (payload) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  localStorage.setItem('BACKEND_URL', backendUrl);
  localStorage.setItem('PAM_LUNA_URL', configuration?.TB_PAM_LUNA_URL || "");
  return axios.post(`${backendUrl}/v2/api/auth/otp/verify`, payload, {
    withCredentials: true,
  });
};

const fetchCaptcha = async () => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  const res = await axios.get(`${backendUrl}/api/captcha`, {
    withCredentials: true,
  });
  const captchaId = res.headers['x-captcha-id'] || '';
  const imagePng = res.data?.imagePng || '';
  return { imagePng, captchaId };
};

const getLdapProviders = async () => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  const res = await axios.get(`${backendUrl}/v2/api/auth/ldap/providers`, {
    withCredentials: true,
  });
  const body = res.data?.data ?? res.data;
  return body;
};
const userSignup = async (user_data) => {
  return axios.post(`${URL}/v2/users/register/`, user_data, { withCredentials: true });
  // return axios.post(`http://192.168.0.84:5000/api/auth/register`, user_data);
};

const userROPC = async (user_data) => {
  const configuration = await fetchConfiguration();
  localStorage.setItem('BACKEND_URL', configuration?.BACKEND_URL);
  localStorage.setItem('PAM_LUNA_URL', configuration?.TB_PAM_LUNA_URL || "");
  const payload = { ...user_data };
  if (payload.username) {
    payload.username = encrypt_Password(payload.username);
  }
  if (payload.password) {
    payload.password = encrypt_Password(payload.password);
  }
  return axios.post(`${configuration?.BACKEND_URL}/api/auth/sso/tbiam/ropc`, payload, {
    withCredentials: true,
  });
};

const getCurrentUser = async (accessToken) => {
  const configuration = await fetchConfiguration();
  console.log("configuration", configuration);
  localStorage.setItem("BACKEND_URL", configuration?.BACKEND_URL);
  return axios.get(`${configuration?.BACKEND_URL}/api/auth/current-user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    withCredentials: true,
    skipSessionHydration: true,
  });
};

const getAuthMe = async (accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  localStorage.setItem('BACKEND_URL', backendUrl);
  const token =
    accessToken != null && String(accessToken).trim() !== ''
      ? accessToken
      : null;
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return api.get(`${backendUrl}/v2/api/auth/me`, {
    headers,
    skipSessionHydration: true,
    showErrorMessage: false,
  });
};


const v1AuthLogout = async (accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  const token =
    accessToken != null && String(accessToken).trim() !== ''
      ? accessToken
      : localStorage.getItem('access_token');
  const cookieAuth = localStorage.getItem('auth_scheme') === 'v2-cookie';
  if (!token && !cookieAuth) {
    return null;
  }
  return axios.post(
    `${backendUrl}/v2/api/auth/logout`,
    {},
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      withCredentials: true,
      skipSessionHydration: true,
    }
  );
};
/** POST /v2/api/auth/logout — Bearer and/or HttpOnly auth cookies. */
const v2AuthLogout = async (accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  const token =
    accessToken != null && String(accessToken).trim() !== ''
      ? accessToken
      : localStorage.getItem('access_token');
  const cookieAuth = localStorage.getItem('auth_scheme') === 'v2-cookie';
  if (!token && !cookieAuth) {
    return null;
  }
  return axios.post(
    `${backendUrl}/v2/api/auth/logout`,
    {},
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      withCredentials: true,
      skipSessionHydration: true,
    }
  );
};

const mfaAuthHeaders = (mfaToken) => ({
  Authorization: `Bearer ${mfaToken}`,
  'Content-Type': 'application/json',
});

const mfaFetchEnrollment = async (mfaToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.post(
    `${backendUrl}/api/auth/mfa/enrollment`,
    {},
    { headers: mfaAuthHeaders(mfaToken), withCredentials: true }
  );
};

const mfaFetchQr = async (mfaToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.post(
    `${backendUrl}/api/auth/mfa/qr`,
    {},
    { headers: mfaAuthHeaders(mfaToken), withCredentials: true }
  );
};

const parseMfaChallengePurpose = (mfaToken) => {
  if (!mfaToken) return null;
  try {
    const base64 = mfaToken.split('.')[1];
    if (!base64) return null;
    const normalized = base64.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized));
    return payload?.purpose || null;
  } catch {
    return null;
  }
};

const mfaVerifyEnrollment = async (mfaToken, otp) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.post(
    `${backendUrl}/api/auth/mfa/enrollment/verify`,
    { otp },
    { headers: mfaAuthHeaders(mfaToken), withCredentials: true }
  );
};

const mfaVerifyLogin = async (mfaToken, otp) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.post(
    `${backendUrl}/api/auth/mfa/verify`,
    { otp },
    { headers: mfaAuthHeaders(mfaToken), withCredentials: true }
  );
};

/** Route OTP verify to enroll or login endpoint based on MFA challenge token purpose. */
const mfaVerifyOtp = async (mfaToken, otp) => {
  const purpose = parseMfaChallengePurpose(mfaToken);
  if (purpose === 'enroll') {
    console.log("mfaVerifyOtp: enroll");
    return mfaVerifyEnrollment(mfaToken, otp);
  }
  return mfaVerifyLogin(mfaToken, otp);
};

const mfaAdminAuthHeaders = (accessToken) => {
  const token =
    accessToken != null && String(accessToken).trim() !== ''
      ? accessToken
      : localStorage.getItem('access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const mfaAdminEnable = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.put(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/enable`,
    {},
    { headers: mfaAdminAuthHeaders(accessToken), withCredentials: true }
  );
};

const mfaAdminDisable = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.put(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/disable`,
    {},
    { headers: mfaAdminAuthHeaders(accessToken), withCredentials: true }
  );
};

const mfaAdminReset = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.delete(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/reset`,
    { headers: mfaAdminAuthHeaders(accessToken), withCredentials: true }
  );
};

// SSO logout using Keycloak refresh token
const ssoLogout = async (refreshToken) => {
  const configuration = await fetchConfiguration();
  return axios.post(
    `${configuration?.BACKEND_URL}/api/auth/sso/tbiam/logout`,
    { refreshToken },
    { headers: { 'Content-Type': 'application/json' }, withCredentials: true }
  );
};


export {
  pamUserLogin,
  userLogin,
  ldapUserLogin,
  requestEmailLoginOtp,
  requestPasswordReset,
  confirmPasswordReset,
  userLoginWithOtp,
  fetchCaptcha,
  getLdapProviders,
  getLdapProvidersLegacy,
  userSignup,
  userROPC,
  ssoLogout,
  getCurrentUser,
  getAuthMe,
  v2AuthLogout,
  v1AuthLogout,
  mfaFetchEnrollment,
  mfaFetchQr,
  mfaVerifyEnrollment,
  mfaVerifyLogin,
  mfaVerifyOtp,
  mfaAdminEnable,
  mfaAdminDisable,
  mfaAdminReset,
};
