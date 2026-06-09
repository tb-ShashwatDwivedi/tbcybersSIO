//home Page APIs
import axios from "axios";
import { TBXMS_BACKEND_IP } from "../../config/Config";
import { fetchConfig } from '../../config';
import { getBackendAPI } from '../../config/getBackendAPI';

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
      headers: {
        "X-Forwarded-For": localIP
      },
    });
  }
  else { 
    return axios.get(`${configuration?.BACKEND_URL}/v1/tbpam/getAuthToken?username=${user_data.username}&password=${user_data.password}`, {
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
  return axios.post(`${backendUrl}/api/auth/login`, user_data);
  // return axios.post(`http://192.168.0.84:5000/api/auth/login`, user_data);
};
const userSignup = async (user_data) => {
  return axios.post(`${URL}/v2/users/register/`, user_data);
  // return axios.post(`http://192.168.0.84:5000/api/auth/register`, user_data);
};

const userROPC = async (user_data) => {
  const configuration = await fetchConfiguration();
  localStorage.setItem('BACKEND_URL', configuration?.BACKEND_URL);
  localStorage.setItem('PAM_LUNA_URL', configuration?.TB_PAM_LUNA_URL || "");
  return axios.post(`${configuration?.BACKEND_URL}/api/auth/sso/tbiam/ropc`, user_data);
};

const getCurrentUser = async (accessToken) => {
  const configuration = await fetchConfiguration();
  console.log("configuration", configuration);
  localStorage.setItem("BACKEND_URL", configuration?.BACKEND_URL);
  return axios.get(`${configuration?.BACKEND_URL}/api/auth/current-user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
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
  userSignup,
  userROPC,
  ssoLogout,
  getCurrentUser,
};
