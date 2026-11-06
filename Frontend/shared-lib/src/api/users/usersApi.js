//home Page APIs
import axios from "axios";
import { TBXMS_BACKEND_IP } from "../../config/Config";
import { fetchConfig } from '../../config';
import { getBackendAPI } from '../../config/getBackendAPI';
import { encryptCredentialFields } from '../../helper/credentialSeal';

const CREDENTIAL_FIELDS = ['username', 'email', 'password', 'newPassword', 'oldPassword'];

async function withSealedCredentials(backendUrl, keyPath, payload) {
  const next = { ...(payload || {}) };
  const fields = {};
  for (const name of CREDENTIAL_FIELDS) {
    if (next[name] != null && String(next[name]) !== '') {
      fields[name] = next[name];
      delete next[name];
    }
  }
  if (!Object.keys(fields).length) return next;
  const keyRes = await axios.get(`${backendUrl}${keyPath}`, { withCredentials: true });
  const spki = keyRes.data?.spki || keyRes.data?.data?.spki;
  if (!spki) throw new Error('Credential key unavailable');
  next.enc = await encryptCredentialFields(spki, fields);
  return next;
}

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
// const URL = `${process.env.REACT_APP_XMSV2_API}`; 
const URL = TBXMS_BACKEND_IP

const pamUserLogin = async (user_data, localIP) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL;
  localStorage.setItem('BACKEND_URL', backendUrl);
  const payload = await withSealedCredentials(backendUrl, '/api/auth/credential-key', {
    username: user_data.username,
    password: user_data.password,
    ...(user_data?.totpCode ? { 'guac-totp': user_data.totpCode } : {}),
  });
  return axios.post(`${backendUrl}/api/auth/pam-session`, payload, {
    headers: {
      "X-Forwarded-For": localIP
    },
    withCredentials: true,
  });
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
    const payload = await withSealedCredentials(backendUrl, '/api/auth/credential-key', {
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
    });
    return axios.post(`${backendUrl}/api/auth/login`, payload, {
      withCredentials: true,
    });
  }

  if (useLdap) {
    return ldapUserLogin({
      username: user_data.username || user_data.email,
      password: user_data.password,
      providerId: user_data.ldapProviderId || user_data.providerId,
      loginDomain: user_data.loginDomain,
    });
  }
  const payload = await withSealedCredentials(
    backendUrl,
    '/v2/api/auth/credential-key',
    user_data
  );
  return axios.post(`${backendUrl}/v2/api/auth/login`, payload, { withCredentials: true });
};

const ldapUserLogin = async ({ username, password, providerId, loginDomain }) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  if (!backendUrl) {
    throw new Error('BACKEND_URL is not configured');
  }
  localStorage.setItem('BACKEND_URL', backendUrl);
  const payload = await withSealedCredentials(backendUrl, '/v2/api/auth/credential-key', {
    username: String(username || '').trim(),
    password,
    providerId: providerId ? String(providerId).trim() : undefined,
    loginDomain: loginDomain ? String(loginDomain).trim() : undefined,
  });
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
  const sealed = await withSealedCredentials(
    backendUrl,
    '/v2/api/auth/credential-key',
    payload
  );
  return axios.post(`${backendUrl}/v2/api/auth/password-reset/confirm`, sealed, {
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

// const fetchCaptcha = async () => {
//   const configuration = await fetchConfiguration();
//   const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
//   if (!backendUrl) {
//     throw new Error('BACKEND_URL is not configured');
//   }
//   const res = await axios.get(`${backendUrl}/api/captcha`, {
//     withCredentials: true,
//   });
//   const captchaId = res.headers['x-captcha-id'] || '';
//   const question = res.data?.question || '';
//   return { question, captchaId };
// };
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
  return axios.post(`${URL}/v2/users/register/`, user_data);
  // return axios.post(`http://192.168.0.84:5000/api/auth/register`, user_data);
};

const userROPC = async (user_data) => {
  const configuration = await fetchConfiguration();
  localStorage.setItem('BACKEND_URL', configuration?.BACKEND_URL);
  localStorage.setItem('PAM_LUNA_URL', configuration?.TB_PAM_LUNA_URL || "");
  const backendUrl = configuration?.BACKEND_URL;
  const payload = await withSealedCredentials(
    backendUrl,
    '/api/auth/credential-key',
    user_data
  );
  return axios.post(`${backendUrl}/api/auth/sso/tbiam/ropc`, payload);
};

const getCurrentUser = async (accessToken) => {
  const configuration = await fetchConfiguration();
  console.log("configuration", configuration);
  localStorage.setItem("BACKEND_URL", configuration?.BACKEND_URL);
  return axios.get(`${configuration?.BACKEND_URL}/api/auth/current-user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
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
      : localStorage.getItem('access_token');
  return axios.get(`${backendUrl}/v2/api/auth/me`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    withCredentials: true,
    skipSessionHydration: true,
  });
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
    { headers: mfaAuthHeaders(mfaToken) }
  );
};

const mfaFetchQr = async (mfaToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.post(
    `${backendUrl}/api/auth/mfa/qr`,
    {},
    { headers: mfaAuthHeaders(mfaToken) }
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
    { headers: mfaAuthHeaders(mfaToken) }
  );
};

const mfaVerifyLogin = async (mfaToken, otp) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.post(
    `${backendUrl}/api/auth/mfa/verify`,
    { otp },
    { headers: mfaAuthHeaders(mfaToken) }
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

const mfaAdminEnable = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.put(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/enable`,
    {},
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
};

const mfaAdminDisable = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.put(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/disable`,
    {},
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
};

const mfaAdminReset = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.delete(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/reset`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
};

// SSO logout using Keycloak refresh token
const ssoLogout = async (refreshToken) => {
  const configuration = await fetchConfiguration();
  return axios.post(
    `${configuration?.BACKEND_URL}/api/auth/sso/tbiam/logout`,
    { refreshToken },
    { headers: { 'Content-Type': 'application/json' } }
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
  userSignup,
  userROPC,
  ssoLogout,
  getCurrentUser,
  getAuthMe,
  v2AuthLogout,
  mfaFetchEnrollment,
  mfaFetchQr,
  mfaVerifyEnrollment,
  mfaVerifyLogin,
  mfaVerifyOtp,
  mfaAdminEnable,
  mfaAdminDisable,
  mfaAdminReset,
};
