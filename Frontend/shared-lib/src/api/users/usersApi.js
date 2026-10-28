//home Page APIs
import axios from "axios";
import { TBXMS_BACKEND_IP } from "../../config/Config";
import { fetchConfig } from '../../config';
import { getBackendAPI } from '../../config/getBackendAPI';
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
// const URL = `${process.env.REACT_APP_XMSV2_API}`; 
const URL = TBXMS_BACKEND_IP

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
  const payload = { ...user_data };
  if (payload.username) {
    payload.username = encrypt_Password(payload.username);
  }
  if (payload.email) {
    payload.email = encrypt_Password(payload.email);
  }
  if (payload.password) {
    payload.password = encrypt_Password(payload.password);
  }
  return axios.post(`${backendUrl}/api/auth/login`, payload, { withCredentials: true });
  // return axios.post(`http://192.168.0.84:5000/api/auth/login`, user_data);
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
  const res = await axios.get(`${backendUrl}/api/auth/ldap-providers`, {
    withCredentials: true,
  });
  return res.data;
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
  const config = { withCredentials: true };
  if (accessToken) {
    config.headers = { Authorization: `Bearer ${accessToken}` };
  }
  return axios.get(`${configuration?.BACKEND_URL}/api/auth/current-user`, config);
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

const mfaAdminEnable = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.put(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/enable`,
    {},
    { headers: { Authorization: `Bearer ${accessToken}` }, withCredentials: true }
  );
};

const mfaAdminDisable = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.put(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/disable`,
    {},
    { headers: { Authorization: `Bearer ${accessToken}` }, withCredentials: true }
  );
};

const mfaAdminReset = async (userId, accessToken) => {
  const configuration = await fetchConfiguration();
  const backendUrl = configuration?.BACKEND_URL || await getBackendAPI();
  return axios.delete(
    `${backendUrl}/api/auth/mfa/admin/users/${userId}/reset`,
    { headers: { Authorization: `Bearer ${accessToken}` }, withCredentials: true }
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
  fetchCaptcha,
  getLdapProviders,
  userSignup,
  userROPC,
  ssoLogout,
  getCurrentUser,
  mfaFetchEnrollment,
  mfaFetchQr,
  mfaVerifyEnrollment,
  mfaVerifyLogin,
  mfaVerifyOtp,
  mfaAdminEnable,
  mfaAdminDisable,
  mfaAdminReset,
};
