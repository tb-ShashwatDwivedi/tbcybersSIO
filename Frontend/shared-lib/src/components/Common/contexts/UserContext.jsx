// import React, { createContext, useContext, useState, useEffect } from "react";
// import axios from "axios";
// import {
//   pamUserLogin,
//   userLogin,
//   userSignup,
//   userROPC,
//   getCurrentUser,
// } from "../../../api/users/usersApi";
// import {
//   getTbiamLogoutUrl,
//   redirectByTbiamRoles,
// } from "../../../api/users/tbiamSsoApi";
// import { resolveSsoBackendUrl } from "../../../api/users/authIntegration";
// import Swal from "sweetalert2";
// import { TOAST_ERROR_CONFIG } from "../../../config/Config";
// import { fetchConfig } from "../../../config";
// import {
//   beginSessionHydration,
//   endSessionHydration,
// } from "../../../helper/sessionHydrationGate";
// import SessionHydrationOverlay from "./SessionHydrationOverlay";
// import { useIdleSessionTimeout } from "../../../hooks/useIdleSessionTimeout";

// const UserContext = createContext();

// export const useUser = () => {
//   const context = useContext(UserContext);
//   if (!context) {
//     throw new Error("useUser must be used within a UserProvider");
//   }
//   return context;
// };

// export const UserProvider = ({ children }) => {
//   const [enabled, setEnabled] = useState(false)
//   const [user, setUser] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [licenseAlerts, setLicenseAlerts] = useState([])
//   const [siemEps, setSiemEps] = useState(null)
//   const [isAuthenticated, setIsAuthenticated] = useState(
//     !!localStorage.getItem("access_token")
//   );
//   const [isAdmin, setIsAdmin] = useState(false);
//   const [user_info, setUserInfo] = useState(null);
//   const [userProfile, setUserProfile] = useState(null);

//   const applyAuthSession = (data) => {
//     const userData = data?.user;
//     if (!userData) return false;

//     const adminFlag = Array.isArray(userData.roles) && userData.roles.includes("admin");

//     if (data.token) localStorage.setItem("access_token", data.token);
//     if (data.refreshToken) localStorage.setItem("refresh_token", data.refreshToken);
//     if (data.tbpamresponse?.authToken) {
//       localStorage.setItem("pam_token", data.tbpamresponse.authToken);
//     } else if (data.tbpamToken) {
//       localStorage.setItem("pam_token", data.tbpamToken);
//     }
//     localStorage.setItem("isAdmin", String(!!adminFlag));

//     setUser(userData);
//     setUserInfo(userData);
//     setUserProfile(data.rbacCatalogExternalUserProfile ?? null);
//     setIsAuthenticated(true);
//     setIsAdmin(!!adminFlag);
//     return true;
//   };

//   const clearInMemoryAuthState = () => {
//     setIsAuthenticated(false);
//     setIsAdmin(false);
//     setUserInfo(null);
//     setUserProfile(null);
//     setUser(null);
//     setSiemEps(null);
//   };

//   const clearPersistedAuthState = () => {
//     const authKeys = [
//       "access_token",
//       "userJWT",
//       "refresh_token",
//       "pam_token",
//       "BACKEND_URL",
//       "PAM_LUNA_URL",
//       "isAdmin",
//       "user_info",
//       "user_profile",
//       "board",
//       "keycloakAccessToken",
//       "keycloakRefreshToken",
//       "keycloak_id_token",
//     ];
//     try {
//       authKeys.forEach((key) => localStorage.removeItem(key));
//     } catch (_) { }
//     try {
//       authKeys.forEach((key) => sessionStorage.removeItem(key));
//     } catch (_) { }
//   };

//   useEffect(() => {
//     const enablePam = async () => {
//       const res = await fetchConfig()
//       const arr = JSON.parse(res?.Configuration)
//       console.log('arr', arr);
//       const isPamEnabled = arr.some(item => item.pam === '1');
//       localStorage.setItem("isPam", isPamEnabled)
//       setEnabled(isPamEnabled)
//     }
//     enablePam()
//   }, [])

//   console.log("isPamEnabled____________________", enabled)

//   // useEffect(() => {
//   //   const checkAuth = async () => {
//   //     try {
//   //       const hasToken = !!localStorage.getItem("access_token");
//   //       const storedUserInfo = localStorage.getItem("user_info");
//   //       const hasUserInfo = !!storedUserInfo;

//   //       if (hasToken && hasUserInfo) {
//   //         const parsed = JSON.parse(storedUserInfo);
//   //         setUser(parsed);
//   //         setUserInfo(parsed);
//   //         setIsAuthenticated(true);
//   //       } else if (hasToken) {
//   //         // Token exists but no user info – inconsistent; clear session (calls API once)
//   //         // logout();
//   //       }
//   //       // If no token: already logged out, do not call logout() again (avoids multiple api/auth/logout)
//   //     } catch (error) {
//   //       console.error("Authentication check failed:", error);
//   //       if (localStorage.getItem("access_token")) // logout();
//   //     } finally {
//   //       setLoading(false);
//   //     }
//   //   };
//   //   checkAuth();
//   // }, []);


//   useEffect(() => {
//     const hydrateSessionFromToken = async () => {
//       const token = localStorage.getItem("access_token");
//       if (!token) {
//         setLoading(false);
//         return;
//       }

//       beginSessionHydration();
//       try {
//         const res = await getCurrentUser(token);
//         if (res.status === 200 && res.data?.user) {
//           applyAuthSession(res.data);
//         } else {
//           clearPersistedAuthState();
//           clearInMemoryAuthState();
//         }
//       } catch (error) {
//         console.error("Failed to hydrate session from current-user:", error);
//         clearPersistedAuthState();
//         clearInMemoryAuthState();
//       } finally {
//         endSessionHydration();
//         setLoading(false);
//       }
//     };

//     hydrateSessionFromToken();
//   }, []);

//   useEffect(() => {
//     const onForcedLogout = () => {
//       clearPersistedAuthState();
//       clearInMemoryAuthState();
//       if (window.location.pathname !== "/login") {
//         window.location.assign("/login");
//       }
//     };
//     window.addEventListener("tb:force-logout", onForcedLogout);
//     return () => {
//       window.removeEventListener("tb:force-logout", onForcedLogout);
//     };
//   }, []);

//   const fetchConfiguration = async () => {
//     try {
//       const configData = await fetchConfig();
//       return configData;
//     } catch (error) {
//       console.error("Failed to load config", error);
//       return {}; // Return an empty object if configuration fails
//     }
//   };

//   // const redirectUserByRole = (roles = []) => {
//   //   const role = roles.find(Boolean); // pick first matched role

//   //   switch (true) {
//   //     // --- IAM ROLES ---
//   //     case roles.includes("tbiam-admin"):
//   //     case roles.includes("tbiam-read-only-user"):
//   //     case roles.includes("tbiam-user"):
//   //       window.location.href = "/iam";
//   //       break;

//   //     // --- VA ROLES ---
//   //     case roles.includes("tbva-admin"):
//   //     case roles.includes("tbva-read-only-user"):
//   //     case roles.includes("tbva-user"):
//   //       window.location.href = "/va";
//   //       break;

//   //     // --- PAM ROLES ---
//   //     case roles.includes("tbpamadmin"):
//   //       window.location.href = "/pam";
//   //       break;

//   //     case roles.includes("tbpamauditer"):
//   //       window.location.href = "/pam/session-list";
//   //       break;

//   //     case roles.includes("tbpamuser"):
//   //       window.location.href = "/pam/workbench";
//   //       break;

//   //     // --- DEFAULT ---
//   //     default:
//   //       window.location.href = "/siem";
//   //       break;
//   //   }
//   // };



//   // PAM LOGIN
//   // const pamLogin = async (
//   //   login,
//   //   password,
//   //   setIsLoading,
//   //   setError,
//   //   captchaValue,
//   //   inputCaptcha
//   // ) => {
//   //   setError(false);
//   //   setIsLoading(true);

//   //   // CAPTCHA CHECK
//   //   if (captchaValue !== inputCaptcha) {
//   //     Swal.fire({
//   //       ...TOAST_ERROR_CONFIG,
//   //       icon: "error",
//   //       title: "Enter correct captcha value",
//   //       iconColor: "#ef4444",
//   //       color: "#1f2937",
//   //     });
//   //     setError(true);
//   //     setIsLoading(false);
//   //     return;
//   //   }

//   //   if (!login || !password) {
//   //     setError(true);
//   //     setIsLoading(false);
//   //     return;
//   //   }

//   //   try {
//   //     const res = await pamUserLogin({ username: login, password });

//   //     // Only proceed if authToken exists
//   //     if (!res?.data?.authToken) {
//   //       throw new Error("Auth token not found");
//   //     }

//   //     // Replicate old userInfo structure so app doesn’t break
//   //     const pamUser = {
//   //       user_id: "pam-user",
//   //       user_name: login,
//   //       user_email: `${login}@pam.local`,
//   //       user_active_status: true,
//   //       groups: [],
//   //       roles: ["tbpamadmin"],   // hardcoded role
//   //       iam_roles: []
//   //     };

//   //     // ---- LocalStorage (same pattern as normal login) ----
//   //     localStorage.setItem("access_token", res.data.authToken);
//   //     localStorage.setItem("pam_token", res.data.authToken);
//   //     localStorage.setItem("refresh_token", "");
//   //     localStorage.setItem("user_info", JSON.stringify(pamUser));
//   //     localStorage.setItem("userRole", "tbpamadmin");
//   //     localStorage.setItem("isAdmin", true);
//   //     localStorage.setItem("BACKEND_URL", "https://192.168.0.19:5002");

//   //     // ---- State updates (same pattern as login) ----
//   //     setError(null);
//   //     setIsLoading(false);
//   //     setIsAuthenticated(true);
//   //     setIsAdmin(true);
//   //     setUserInfo(pamUser);
//   //     setUser(pamUser);

//   //     // ---- Redirect ----
//   //     window.location.replace("/pam");
//   //   } catch (error) {
//   //     Swal.fire({
//   //       ...TOAST_ERROR_CONFIG,
//   //       icon: "error",
//   //       title:
//   //         error?.response?.data?.error?.message ||
//   //         "Something went wrong! Please try again.",
//   //       iconColor: "#ef4444",
//   //       color: "#1f2937",
//   //     });

//   //     setError(true);
//   //     setIsLoading(false);
//   //   }
//   // };

//   // PAM LOGIN
//   // const pamLogin = async (
//   //   login,
//   //   password,
//   //   setIsLoading,
//   //   setError,
//   //   captchaValue,
//   //   inputCaptcha
//   // ) => {
//   //   setError(false);
//   //   setIsLoading(true);

//   //   // CAPTCHA CHECK
//   //   if (captchaValue !== inputCaptcha) {
//   //     Swal.fire({
//   //       ...TOAST_ERROR_CONFIG,
//   //       icon: "error",
//   //       title: "Enter correct captcha value",
//   //       iconColor: "#ef4444",
//   //       color: "#1f2937",
//   //     });
//   //     setError(true);
//   //     setIsLoading(false);
//   //     return;
//   //   }

//   //   if (!login || !password) {
//   //     setError(true);
//   //     setIsLoading(false);
//   //     return;
//   //   }

//   //   try {
//   //     const res = await pamUserLogin({ username: login, password });

//   //     // Only proceed if authToken exists
//   //     if (!res?.data?.authToken) {
//   //       throw new Error("Auth token not found");
//   //     }

//   //     // Replicate old userInfo structure so app doesn’t break
//   //     const pamUser = {
//   //       user_id: "pam-user",
//   //       user_name: login,
//   //       user_email: `${login}@pam.local`,
//   //       user_active_status: true,
//   //       groups: [],
//   //       roles: ["tbpamadmin"],   // hardcoded role
//   //       iam_roles: []
//   //     };

//   //     // ---- LocalStorage (same pattern as normal login) ----
//   //     localStorage.setItem("access_token", res.data.authToken);
//   //     localStorage.setItem("pam_token", res.data.authToken);
//   //     localStorage.setItem("refresh_token", "");
//   //     localStorage.setItem("user_info", JSON.stringify(pamUser));
//   //     localStorage.setItem("userRole", "tbpamadmin");
//   //     localStorage.setItem("isAdmin", true);
//   //     localStorage.setItem("BACKEND_URL", "https://192.168.0.19:5002");

//   //     // ---- State updates (same pattern as login) ----
//   //     setError(null);
//   //     setIsLoading(false);
//   //     setIsAuthenticated(true);
//   //     setIsAdmin(true);
//   //     setUserInfo(pamUser);
//   //     setUser(pamUser);

//   //     // ---- Redirect ----
//   //     window.location.replace("/pam");
//   //   } catch (error) {
//   //     Swal.fire({
//   //       ...TOAST_ERROR_CONFIG,
//   //       icon: "error",
//   //       title:
//   //         error?.response?.data?.error?.message ||
//   //         "Something went wrong! Please try again.",
//   //       iconColor: "#ef4444",
//   //       color: "#1f2937",
//   //     });

//   //     setError(true);
//   //     setIsLoading(false);
//   //   }
//   // };


//   const login = async (
//     login,
//     password,
//     history,
//     setIsLoading,
//     setError,
//     captchaValue,
//     inputCaptcha,
//     localIP,
//     setErrorMessage,
//     totpCode,
//     useLdap
//   ) => {
//     setError(false);
//     setIsLoading(true);

//     // --- CAPTCHA CHECK ---
//     if (captchaValue !== inputCaptcha) {
//       Swal.fire({
//         ...TOAST_ERROR_CONFIG,
//         icon: "error",
//         title: "Enter correct captcha value",
//         iconColor: "#ef4444",
//         color: "#1f2937",
//       });
//       setError(true);
//       setIsLoading(false);
//       return;
//     }

//     if (!login || !password) {
//       setIsAuthenticated(false);
//       setError(true);
//       setIsLoading(false);
//       return;
//     }
//     let res;
//     try {
//       const loginPayload = {
//         username: login,
//         password,
//         ...(useLdap ? { useLdap: true } : {}),
//       };
//       if (totpCode) {
//         res = enabled
//           ? await pamUserLogin({ username: login, password, totpCode }, localIP)
//           : await userLogin(loginPayload);
//       } else {
//         res = enabled
//           ? await pamUserLogin({ username: login, password }, localIP)
//           : await userLogin(loginPayload);
//       }
//       setErrorMessage(res);
//       if ((!enabled && res.status !== 200) || (enabled && !res.data.authToken)) {
//         const error = new Error("Login failed");
//         error.response = res; // 🔥 keep backend response
//         throw error;
//       }

//       const { data } = res;

//       if (enabled) {
//         // --- PAM LOGIN ---
//         if (!data?.authToken) throw new Error("Auth token not found");

//         const pamUser = {
//           username: data.username,
//           roles: [],
//           iam_roles: ["tbpamadmin"], // so this condition becomes true
//         };


//         localStorage.setItem("access_token", data.authToken);
//         localStorage.setItem("isAdmin", "true");
//         // localStorage.setItem("user_role", "tbpamadmin");

//         setUser(pamUser);
//         setUserInfo(pamUser);
//         setUserProfile(null);
//         setIsAuthenticated(true);
//         setIsAdmin(true);

//         // --- REDIRECT ---
//         window.location.href = "/pam";
//         return; // stop further execution

//       }


//       if (!data?.user) throw new Error("User details unavailable");

//       localStorage.setItem("access_token", data.token);
//       localStorage.setItem("pam_token", data?.tbpamresponse?.authToken);
//       localStorage.setItem("refresh_token", data.refreshToken);

//       applyAuthSession(data);

//       setError(null);
//       setIsLoading(false);

//       // redirectByTbiamRoles(data.user);

//     } catch (error) {
//       const errData = error?.response?.data?.data;

//       // 🔥 Let UI handle TOTP modal
//       if (
//         errData?.translatableMessage?.key ===
//         "TOTP.INFO_ENROLL_REQUIRED"
//       ) {
//         setIsLoading(false)
//         throw error;
//       }
//       Swal.fire({
//         ...TOAST_ERROR_CONFIG,
//         icon: "error",
//         title:
//           error?.response?.data?.error?.message ||
//           error?.response?.data?.message ||
//           error?.response?.data?.data?.message ||
//           "Something went wrong!",
//       });

//       setError(true);
//       setIsLoading(false);

//       throw error;
//     }
//   };

//   const loginROPC = async (
//     username,
//     password,
//     history,
//     setIsLoading,
//     setError
//   ) => {
//     setError(false);
//     setIsLoading(true);

//     if (!!username && !!password) {
//       try {
//         const res = await userROPC({
//           username: username,
//           password: password,
//         });

//         const { data } = res;
//         if (res.status === 200) {
//           if (!data.user) {
//             throw new Error("user details unavailable");
//           }
//           // Store all tokens from ROPC response
//           localStorage.setItem("access_token", data?.token);
//           localStorage.setItem("pam_token", data?.tbpamresponse?.authToken || "");
//           localStorage.setItem("refresh_token", data?.refreshToken);
//           localStorage.setItem(
//             "keycloakAccessToken",
//             data?.keycloakAccessToken || ""
//           );
//           localStorage.setItem(
//             "keycloakRefreshToken",
//             data?.keycloakRefreshToken || ""
//           );
//           applyAuthSession(data);

//           setError(null);
//           setIsLoading(false);

//           // redirectByTbiamRoles(data?.user);
//         }

//         if (data.code === -1) {
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "error",
//             title: data.message,
//             iconColor: "#ef4444",
//             color: "#1f2937",
//           });
//           setError(true);
//           setIsLoading(false);
//           return;
//         }
//       } catch (error) {
//         const statusCode = error?.response?.status;
//         localStorage.removeItem("BACKEND_URL");
//         localStorage.removeItem("PAM_LUNA_URL");

//         if (statusCode == 401) {
//           console.log("ROPC 401 error");
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "error",
//             title: "Invalid username or password",
//             iconColor: "#ef4444",
//             color: "#1f2937",
//           });
//         } else if (statusCode == 400) {
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "error",
//             title: "Invalid request. Please check your credentials.",
//             iconColor: "#ef4444",
//             color: "#1f2937",
//           });
//         } else {
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "error",
//             title: error.message || "ROPC login failed",
//             iconColor: "#ef4444",
//             color: "#1f2937",
//           });
//         }
//         setError(true);
//         setIsLoading(false);
//       }
//     } else {
//       setIsAuthenticated(false);
//       setError(true);
//       setIsLoading(false);
//     }
//   };

//   const signUp = async (data, history) => {
//     if (data) {
//       try {
//         const res = await userSignup(data);
//         if (res.status === 201) {
//           const { data } = res;
//           localStorage.setItem("access_token", data?.token);
//           applyAuthSession(data);
//           window.location.href = "/siem";
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "success",
//             title: res.data.message,
//             iconColor: "#10b981",
//             color: "#1f2937",
//           });
//         } else {
//           Swal.fire({
//             ...TOAST_ERROR_CONFIG,
//             icon: "warning",
//             title: res.data.message,
//             iconColor: "#f59e0b",
//             color: "#1f2937",
//           });
//         }
//       } catch (res) {
//         Swal.fire({
//           ...TOAST_ERROR_CONFIG,
//           icon: "error",
//           title: res,
//           iconColor: "#ef4444",
//           color: "#1f2937",
//         });
//       }
//     } else {
//       Swal.fire({
//         ...TOAST_ERROR_CONFIG,
//         icon: "error",
//         title: "Something went wrong",
//         iconColor: "#ef4444",
//         color: "#1f2937",
//       });
//     }
//   };

//   const signOut = async (history) => {
//     const userId = user?.user_id ?? user_info?.user_id ?? null;
//     const configuration = await fetchConfiguration();

//     const keycloakRefreshToken = localStorage.getItem("keycloakRefreshToken");
//     const idTokenHint = localStorage.getItem("keycloak_id_token");
//     const postLogoutRedirect = `${window.location.origin}/login`;

//     const ssoBase =
//       resolveSsoBackendUrl(configuration) || configuration?.BACKEND_URL;

//     const accessToken = localStorage.getItem("access_token");
//     const tbiamRealm = localStorage.getItem("tbiam_realm");

//     if (ssoBase && (keycloakRefreshToken || idTokenHint)) {
//       try {
//         await axios.post(
//           `${ssoBase}/api/auth/sso/tbiam/logout`,
//           {
//             refreshToken: keycloakRefreshToken || undefined,
//             idTokenHint: idTokenHint || undefined,
//             realm: tbiamRealm || undefined,
//           },
//           {
//             headers: accessToken
//               ? { Authorization: `Bearer ${accessToken}` }
//               : {},
//             timeout: 8000,
//           }
//         );
//       } catch (error) {
//         console.error("SSO logout (revoke) failed:", error);
//       }
//     }

//     if (userId) {
//       try {
//         await axios.post(
//           `${configuration?.BACKEND_URL}/v1/tbnac/create_user_activity`,
//           {
//             user_id: userId,
//             event_type: "logout",
//           },
//           {
//             timeout: 8000,
//           }
//         );
//       } catch (error) {
//         console.error("Error logging user activity:", error);
//       }
//     }

//     try {
//       await axios.post(
//         `${configuration?.BACKEND_URL}/api/auth/logout`,
//         {},
//         {
//           headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
//           timeout: 8000,
//         }
//       );
//     } catch (error) {
//       console.error("api/auth/logout failed:", error);
//     }

//     let oidcLogoutUrl = null;
//     if (idTokenHint && ssoBase) {
//       try {
//         oidcLogoutUrl = await getTbiamLogoutUrl(
//           postLogoutRedirect,
//           idTokenHint,
//           tbiamRealm || undefined
//         );
//       } catch (error) {
//         console.error("TB IAM logout-url failed:", error);
//       }
//     }

//     clearPersistedAuthState();
//     clearInMemoryAuthState();

//     if (oidcLogoutUrl) {
//       window.location.href = oidcLogoutUrl;
//       return;
//     }

//     if (history?.push) {
//       history.push("/login");
//       return;
//     }
//     window.location.assign("/login");
//   };

//   const logout = async (history) => {
//     await signOut(history);
//   };

//   useIdleSessionTimeout({
//     enabled: isAuthenticated && !loading,
//     onIdleLogout: () => signOut(null),
//   });

//   return (
//     <UserContext.Provider
//       value={{
//         user,
//         loading,
//         isAuthenticated,
//         isAdmin,
//         user_info,
//         licenseAlerts,
//         userProfile,
//         setLicenseAlerts,
//         siemEps,
//         setSiemEps,
//         login,
//         loginROPC,
//         logout,
//         signUp,
//         signOut,
//         setUserProfile
//       }}
//     >
//       {loading && <SessionHydrationOverlay />}
//       {!loading && children}
//     </UserContext.Provider>
//   );
// };
import React, { createContext, useContext, useState, useEffect } from "react";
import axios from "axios";
import {
  pamUserLogin,
  userLogin,
  ldapUserLogin,
  requestEmailLoginOtp,
  userLoginWithOtp,
  userSignup,
  userROPC,
  getAuthMe,
  v2AuthLogout,
} from "../../../api/users/usersApi";
import { getTbiamLogoutUrl } from "../../../api/users/tbiamSsoApi";
import { resolveSsoBackendUrl } from "../../../api/users/authIntegration";
import Swal from "sweetalert2";
import { TOAST_ERROR_CONFIG } from "../../../config/Config";
import { fetchConfig, parseConfiguration } from "../../../config";
import { useIdleSessionTimeout } from "../../../hooks/useIdleSessionTimeout";
import {
  persistPamTokenFromAuthData,
  resolvePamTokenFromLogin,
} from "../../../helper/pamLoginToken";
import {
  hasStoredAuthSession,
  isV2CookieAuthScheme,
  shouldAttemptSessionHydration,
  takeLoggedOutRequest,
} from "../../../helper/authSessionStorage";
import {
  beginSessionHydration,
  endSessionHydration,
} from "../../../helper/sessionHydrationGate";

const UserContext = createContext();

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
};

export const UserProvider = ({ children }) => {
  const [enabled, setEnabled] = useState(false)
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [licenseAlerts, setLicenseAlerts] = useState([])
  const [siemEps, setSiemEps] = useState(null)
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    if (takeLoggedOutRequest()) return false;
    return hasStoredAuthSession();
  });
  const [isAdmin, setIsAdmin] = useState(false);
  const [user_info, setUserInfo] = useState(null);
  const [userMappedProfile, setUserMappedProfile] = useState(() => {
    try {
      const raw = localStorage.getItem("mapped_profile");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [userProfile, setUserProfile] = useState(() => {
    try {
      const raw = localStorage.getItem("user_profile");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const clearInMemoryAuthState = () => {
    setIsAuthenticated(false);
    setIsAdmin(false);
    setUserInfo(null);
    setUserProfile(null);
    setUserMappedProfile(null);
    setUser(null);
    setSiemEps(null);
  };

  const shouldCallV2Logout = (accessToken) => {
    const scheme = localStorage.getItem("auth_scheme");
    if (scheme === "v2-cookie") return true;
    if (scheme === "v2") return true;
    if (!accessToken || typeof accessToken !== "string") return false;
    try {
      const base64 = accessToken.split(".")[1];
      if (!base64) return false;
      const normalized = base64.replace(/-/g, "+").replace(/_/g, "/");
      const payload = JSON.parse(atob(normalized));
      return Boolean(payload?.tenantId && payload?.jti);
    } catch {
      return false;
    }
  };

  const resolveIsSsoUser = () => {
    const session = user_info || user;
    if (session?.account_type === "sso" || session?.sso_user_id) {
      return true;
    }
    if (session?.identity_source) {
      return session.identity_source !== "local";
    }
    if (session?.account_type) {
      return session.account_type !== "local";
    }
    try {
      const stored = JSON.parse(localStorage.getItem("user_info") || "null");
      if (stored?.account_type === "sso" || stored?.sso_user_id) return true;
      if (stored?.identity_source) return stored.identity_source !== "local";
      if (stored?.account_type) return stored.account_type !== "local";
    } catch {
      /* ignore */
    }
    const kcRefresh = String(localStorage.getItem("keycloakRefreshToken") || "").trim();
    const kcAccess = String(localStorage.getItem("keycloakAccessToken") || "").trim();
    if (kcRefresh || kcAccess) return true;
    return false;
  };

  const shellLoginUrl = (configured) => {
    const fallback = `${window.location.origin}/login?logged_out=1`;
    if (!configured) return fallback;
    try {
      const url = new URL(configured, window.location.origin);
      // Configured post-logout sometimes points at the shell home (/cybersio).
      url.pathname = "/login";
      url.search = "logged_out=1";
      url.hash = "";
      return url.toString();
    } catch {
      return fallback;
    }
  };

  const redirectToLogin = (history) => {
    const loginPath = "/login?logged_out=1";
    const loginUrl = `${window.location.origin}${loginPath}`;
    if (history?.push) {
      history.push(loginPath);
    }
    window.location.replace(loginUrl);
  };

  const clearPersistedAuthState = () => {
    const authKeys = [
      "access_token",
      "userJWT",
      "refresh_token",
      "session_id",
      "token_expires_in",
      "auth_scheme",
      "pam_token",
      "BACKEND_URL",
      "PAM_LUNA_URL",
      "isAdmin",
      "mapped_profile",
      "user_info",
      "user_profile",
      "board",
      "keycloakAccessToken",
      "keycloakRefreshToken",
      "keycloak_id_token",
      "rbac_selected_tenant_id",
      "selectedCategory",
      "tbiam_realm",
    ];
    try {
      authKeys.forEach((key) => localStorage.removeItem(key));
    } catch (_) { }
    try {
      sessionStorage.clear();
    } catch (_) { }
  };

  useEffect(() => {
    const enablePam = async () => {
      try {
        const res = await fetchConfig();
        console.log('res', res)
        const arr = parseConfiguration(res, []);
        const isPamEnabled = Array.isArray(arr) && arr.some((item) => {
          item.pam === '1'

        }
        );
        localStorage.setItem('isPam', isPamEnabled);
        setEnabled(isPamEnabled);
      } catch (error) {
        console.error('Failed to load PAM configuration:', error);
        localStorage.setItem('isPam', false);
        setEnabled(false);
      }
    };
    enablePam();
  }, []);


  // useEffect(() => {
  //   const checkAuth = async () => {
  //     try {
  //       const hasToken = !!localStorage.getItem("access_token");
  //       const storedUserInfo = localStorage.getItem("user_info");
  //       const hasUserInfo = !!storedUserInfo;

  //       if (hasToken && hasUserInfo) {
  //         const parsed = JSON.parse(storedUserInfo);
  //         setUser(parsed);
  //         setUserInfo(parsed);
  //         setIsAuthenticated(true);
  //       } else if (hasToken) {
  //         // Token exists but no user info – inconsistent; clear session (calls API once)
  //         // logout();
  //       }
  //       // If no token: already logged out, do not call logout() again (avoids multiple api/auth/logout)
  //     } catch (error) {
  //       console.error("Authentication check failed:", error);
  //       if (localStorage.getItem("access_token")) // logout();
  //     } finally {
  //       setLoading(false);
  //     }
  //   };
  //   checkAuth();
  // }, []);


  const isV2AdminUser = (userData) => {
    const roles = userData?.roles || [];
    return roles.some((role) => {
      const name = typeof role === "string" ? role : role?.name;
      return name === "SUPER_ADMIN" || name === "admin";
    });
  };

  const storeV2AuthTokens = (tokenData) => {
    if (!tokenData?.accessToken) {
      throw new Error("Access token unavailable");
    }
    localStorage.setItem("auth_scheme", "v2");
    localStorage.setItem("access_token", tokenData.accessToken);
    if (tokenData.refreshToken) {
      localStorage.setItem("refresh_token", tokenData.refreshToken);
    }
    if (tokenData.sessionId) {
      localStorage.setItem("session_id", tokenData.sessionId);
    }
    if (tokenData.expiresIn != null) {
      localStorage.setItem("token_expires_in", String(tokenData.expiresIn));
    }
    persistPamTokenFromAuthData(tokenData);
  };

  const storeV2CookieSession = (sessionData) => {
    if (!sessionData) {
      throw new Error("Session unavailable");
    }
    localStorage.setItem("auth_scheme", "v2-cookie");
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    if (sessionData.sessionId) {
      localStorage.setItem("session_id", String(sessionData.sessionId));
    }
    if (sessionData.expiresIn != null) {
      localStorage.setItem("token_expires_in", String(sessionData.expiresIn));
    }
  };

  const hasV2CookieSession = () => isV2CookieAuthScheme();

  const extractMeUser = (res) => {
    const body = res?.data;
    if (!body) return null;
    if (body.data && (body.data.id || body.data.username)) return body.data;
    if (body.id || body.username) return body;
    if (body.user) return body.user;
    return null;
  };

  const applyV2AuthSession = (userData) => {
    if (!userData) {
      throw new Error("User details unavailable");
    }
    const admin = isV2AdminUser(userData);
    setIsAuthenticated(true);
    setIsAdmin(admin);
    setUserInfo(userData);
    setUser(userData);
    setLoading(false);
  };

  const hydrateUserFromToken = async (accessToken) => {
    const res = await getAuthMe(accessToken);
    const userData = extractMeUser(res);
    if (!userData) {
      throw new Error("User details unavailable");
    }
    applyV2AuthSession(userData);
    return userData;
  };

  const restoreLegacySessionFromStorage = () => {
    const storedUserInfo = localStorage.getItem("user_info");
    if (!storedUserInfo) {
      throw new Error("User details unavailable");
    }
    const parsed = JSON.parse(storedUserInfo);
    const admin =
      parsed?.roles?.includes?.("admin") ||
      parsed?.roles?.includes?.("super_admin") ||
      localStorage.getItem("isAdmin") === "true";
    setIsAuthenticated(true);
    setIsAdmin(Boolean(admin));
    setUserInfo(parsed);
    setUser(parsed);
    try {
      const profileRaw = localStorage.getItem("user_profile");
      if (profileRaw) setUserProfile(JSON.parse(profileRaw));
      const mappedRaw = localStorage.getItem("mapped_profile");
      if (mappedRaw) setUserMappedProfile(JSON.parse(mappedRaw));
    } catch {
      /* ignore corrupt profile JSON */
    }
  };

  useEffect(() => {
    const hydrateSession = async () => {
      if (!shouldAttemptSessionHydration()) {
        setLoading(false);
        return;
      }

      const token = localStorage.getItem("access_token");
      const cookieV2Session = hasV2CookieSession();

      const ssoPending = new URLSearchParams(window.location.search).get(
        "sso_pending"
      );
      if (ssoPending) {
        setLoading(false);
        return;
      }

      let useLegacyRBAC = false;
      try {
        const configuration = await fetchConfig();
        useLegacyRBAC = configuration?.USE_LEGACY_RBAC === true;
      } catch (error) {
        console.error("Failed to read legacy RBAC config:", error);
      }

      beginSessionHydration();
      try {
        // Legacy: restore from user_info when bearer token OR cookie session.
        if (useLegacyRBAC && (token || cookieV2Session)) {
          restoreLegacySessionFromStorage();
        } else if (token || cookieV2Session) {
          await hydrateUserFromToken(token || null);
        } else {
          setLoading(false);
        }
      } catch (error) {
        console.error("Session hydration failed:", error);
        if (error?.response?.status === 401 || error?.response?.status === 403) {
          clearPersistedAuthState();
          clearInMemoryAuthState();
        }
      } finally {
        endSessionHydration();
        setLoading(false);
      }
    };

    hydrateSession();
  }, []);

  useEffect(() => {
    const onForcedLogout = () => {
      clearPersistedAuthState();
      clearInMemoryAuthState();
      if (window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    };
    window.addEventListener("tb:force-logout", onForcedLogout);
    return () => {
      window.removeEventListener("tb:force-logout", onForcedLogout);
    };
  }, []);

  const fetchConfiguration = async () => {
    try {
      const configData = await fetchConfig();
      return configData;
    } catch (error) {
      console.error("Failed to load config", error);
      return {}; // Return an empty object if configuration fails
    }
  };

  // const redirectUserByRole = (roles = []) => {
  //   const role = roles.find(Boolean); // pick first matched role

  //   switch (true) {
  //     // --- IAM ROLES ---
  //     case roles.includes("tbiam-admin"):
  //     case roles.includes("tbiam-read-only-user"):
  //     case roles.includes("tbiam-user"):
  //       window.location.href = "/iam";
  //       break;

  //     // --- VA ROLES ---
  //     case roles.includes("tbva-admin"):
  //     case roles.includes("tbva-read-only-user"):
  //     case roles.includes("tbva-user"):
  //       window.location.href = "/va";
  //       break;

  //     // --- PAM ROLES ---
  //     case roles.includes("tbpamadmin"):
  //       window.location.href = "/pam";
  //       break;

  //     case roles.includes("tbpamauditer"):
  //       window.location.href = "/pam/session-list";
  //       break;

  //     case roles.includes("tbpamuser"):
  //       window.location.href = "/pam/workbench";
  //       break;

  //     // --- DEFAULT ---
  //     default:
  //       window.location.href = "/siem";
  //       break;
  //   }
  // };



  // PAM LOGIN
  // const pamLogin = async (
  //   login,
  //   password,
  //   setIsLoading,
  //   setError,
  //   captchaValue,
  //   inputCaptcha
  // ) => {
  //   setError(false);
  //   setIsLoading(true);

  //   // CAPTCHA CHECK
  //   if (captchaValue !== inputCaptcha) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title: "Enter correct captcha value",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   if (!login || !password) {
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   try {
  //     const res = await pamUserLogin({ username: login, password });

  //     // Only proceed if authToken exists
  //     if (!res?.data?.authToken) {
  //       throw new Error("Auth token not found");
  //     }

  //     // Replicate old userInfo structure so app doesn’t break
  //     const pamUser = {
  //       user_id: "pam-user",
  //       user_name: login,
  //       user_email: `${login}@pam.local`,
  //       user_active_status: true,
  //       groups: [],
  //       roles: ["tbpamadmin"],   // hardcoded role
  //       iam_roles: []
  //     };

  //     // ---- LocalStorage (same pattern as normal login) ----
  //     localStorage.setItem("access_token", res.data.authToken);
  //     localStorage.setItem("pam_token", res.data.authToken);
  //     localStorage.setItem("refresh_token", "");
  //     localStorage.setItem("user_info", JSON.stringify(pamUser));
  //     localStorage.setItem("userRole", "tbpamadmin");
  //     localStorage.setItem("isAdmin", true);
  //     localStorage.setItem("BACKEND_URL", "https://192.168.0.19:5002");

  //     // ---- State updates (same pattern as login) ----
  //     setError(null);
  //     setIsLoading(false);
  //     setIsAuthenticated(true);
  //     setIsAdmin(true);
  //     setUserInfo(pamUser);
  //     setUser(pamUser);

  //     // ---- Redirect ----
  //     window.location.replace("/pam");
  //   } catch (error) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title:
  //         error?.response?.data?.error?.message ||
  //         "Something went wrong! Please try again.",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });

  //     setError(true);
  //     setIsLoading(false);
  //   }
  // };

  // PAM LOGIN
  // const pamLogin = async (
  //   login,
  //   password,
  //   setIsLoading,
  //   setError,
  //   captchaValue,
  //   inputCaptcha
  // ) => {
  //   setError(false);
  //   setIsLoading(true);

  //   // CAPTCHA CHECK
  //   if (captchaValue !== inputCaptcha) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title: "Enter correct captcha value",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   if (!login || !password) {
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   try {
  //     const res = await pamUserLogin({ username: login, password });

  //     // Only proceed if authToken exists
  //     if (!res?.data?.authToken) {
  //       throw new Error("Auth token not found");
  //     }

  //     // Replicate old userInfo structure so app doesn’t break
  //     const pamUser = {
  //       user_id: "pam-user",
  //       user_name: login,
  //       user_email: `${login}@pam.local`,
  //       user_active_status: true,
  //       groups: [],
  //       roles: ["tbpamadmin"],   // hardcoded role
  //       iam_roles: []
  //     };

  //     // ---- LocalStorage (same pattern as normal login) ----
  //     localStorage.setItem("access_token", res.data.authToken);
  //     localStorage.setItem("pam_token", res.data.authToken);
  //     localStorage.setItem("refresh_token", "");
  //     localStorage.setItem("user_info", JSON.stringify(pamUser));
  //     localStorage.setItem("userRole", "tbpamadmin");
  //     localStorage.setItem("isAdmin", true);
  //     localStorage.setItem("BACKEND_URL", "https://192.168.0.19:5002");

  //     // ---- State updates (same pattern as login) ----
  //     setError(null);
  //     setIsLoading(false);
  //     setIsAuthenticated(true);
  //     setIsAdmin(true);
  //     setUserInfo(pamUser);
  //     setUser(pamUser);

  //     // ---- Redirect ----
  //     window.location.replace("/pam");
  //   } catch (error) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title:
  //         error?.response?.data?.error?.message ||
  //         "Something went wrong! Please try again.",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });

  //     setError(true);
  //     setIsLoading(false);
  //   }
  // };


  const applyCyberSioLoginSession = (data) => {
    if (!data?.user) {
      throw new Error('User details unavailable');
    }

    // Gateway Set-Cookie is the session. Do not copy token/refreshToken into localStorage.
    localStorage.setItem('auth_scheme', 'legacy-cookie');
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('userJWT');

    const pamToken = resolvePamTokenFromLogin(data);
    if (pamToken) {
      localStorage.setItem('pam_token', pamToken);
    } else {
      localStorage.removeItem('pam_token');
    }

    localStorage.setItem(
      'isAdmin',
      String(!!data.user.roles?.includes('admin'))
    );
    localStorage.setItem('user_info', JSON.stringify(data.user));
    localStorage.setItem(
      'user_profile',
      JSON.stringify(data.rbacCatalogExternalUserProfile || null)
    );
    localStorage.setItem(
      'mapped_profile',
      JSON.stringify(data.user_profiles ?? null)
    );

    setIsAuthenticated(true);
    setIsAdmin(data.user.roles?.includes('admin'));
    setUserInfo(data.user);
    setUserProfile(data.rbacCatalogExternalUserProfile ?? null);
    setUser(data.user);
    setUserMappedProfile(data.user_profiles ?? null);
  };

  // const login = async (
  //   login,
  //   password,
  //   history,
  //   setIsLoading,
  //   setError,
  //   captchaValue,
  //   inputCaptcha,
  //   captchaId,
  //   localIP,
  //   setErrorMessage,
  //   totpCode,
  //   useLdap,
  //   ldapProviderId
  // ) => {
  //   setError(false);
  //   setIsLoading(true);

  //   if (!String(inputCaptcha || '').trim()) {
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title: "Enter captcha value",
  //       iconColor: "#ef4444",
  //       color: "#1f2937",
  //     });
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }

  //   if (!login || !password) {
  //     setIsAuthenticated(false);
  //     setError(true);
  //     setIsLoading(false);
  //     return;
  //   }
  //   let res;
  //   try {
  //     const loginPayload = {
  //       username: login,
  //       password,
  //       tenantSlug:'default',
  //       captcha: String(inputCaptcha).trim(),
  //       ...(captchaId ? { captchaId: String(captchaId).trim() } : {}),
  //       ...(useLdap ? { useLdap: true, ldapProviderId } : {}),
  //     };
  //     if (totpCode) {
  //       res = enabled ? await pamUserLogin({ username: login, password, totpCode }, localIP) : await userLogin(loginPayload);
  //     }
  //     else {
  //       res = enabled ? await pamUserLogin({ username: login, password }, localIP) : await userLogin(loginPayload);
  //     }
  //     setErrorMessage(res);
  //     if ((!enabled && res.status !== 200) || (enabled && !res.data.authToken)) {
  //       const error = new Error("Login failed");
  //       error.response = res; // 🔥 keep backend response
  //       throw error;
  //     }

  //     const { data } = res;

  //     if (enabled) {
  //       // --- PAM LOGIN ---
  //       if (!data?.authToken) throw new Error("Auth token not found");

  //       const pamUser = {
  //         username: data.username,
  //         roles: [],
  //         iam_roles: ["tbpamadmin"], // so this condition becomes true
  //       };


  //       localStorage.setItem("access_token", data.authToken);
  //       localStorage.setItem("user_info", JSON.stringify(pamUser));
  //       localStorage.setItem("isAdmin", true);
  //       localStorage.setItem("user_role", "tbpamadmin");
  //       localStorage.setItem("mapped_profile", JSON.stringify(null));

  //       // --- STATE UPDATES ---
  //       setUser(pamUser);
  //       setUserInfo(pamUser);
  //       setIsAuthenticated(true);
  //       setIsAdmin(true);

  //       // --- REDIRECT ---
  //       window.location.href = "/pam";
  //       return; // stop further execution

  //     }


  //     if (!data?.user) {
  //       if (data?.mfaEnrollmentRequired || data?.mfaRequired) {
  //         const mfaErr = new Error('MFA_REQUIRED');
  //         mfaErr.mfa = data;
  //         setIsLoading(false);
  //         throw mfaErr;
  //       }
  //       throw new Error('User details unavailable');
  //     }

  //     // --- TOKEN STORAGE ---
  //     applyCyberSioLoginSession(data);
  //     setIsLoading(false);

  //     // redirectByTbiamRoles(data.user);

  //   } catch (error) {
  //     if (error?.message === 'MFA_REQUIRED' && error?.mfa) {
  //       setIsLoading(false);
  //       throw error;
  //     }
  //     const errData = error?.response?.data?.data;

  //     // 🔥 Let UI handle TOTP modal
  //     if (
  //       errData?.translatableMessage?.key ===
  //       "TOTP.INFO_ENROLL_REQUIRED"
  //     ) {
  //       setIsLoading(false)
  //       throw error;
  //     }
  //     Swal.fire({
  //       ...TOAST_ERROR_CONFIG,
  //       icon: "error",
  //       title:
  //         error?.response?.data?.error?.message ||
  //         error?.response?.data?.message ||
  //         error?.response?.data?.data?.message ||
  //         "Something went wrong!",
  //     });

  //     setError(true);
  //     setIsLoading(false);

  //     throw error;
  //   }
  // };

  const captchaFields = (inputCaptcha, captchaId) => ({
    captcha: String(inputCaptcha).trim(),
    ...(captchaId ? { captchaId: String(captchaId).trim() } : {}),
  });

  const assertCaptchaEntered = (inputCaptcha, setError, setIsLoading) => {
    if (!String(inputCaptcha || "").trim()) {
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title: "Enter captcha value",
        iconColor: "#ef4444",
        color: "#1f2937",
      });
      setError(true);
      setIsLoading(false);
      return false;
    }
    return true;
  };

  const finishV2AuthLogin = async (res, setErrorMessage, setError, setIsLoading) => {
    setErrorMessage?.(res);

    if (res.status !== 200 && res.status !== 201) {
      const error = new Error("Login failed");
      error.response = res;
      throw error;
    }

    const body = res.data;
    if (body?.mfaEnrollmentRequired || body?.mfaRequired) {
      const mfaErr = new Error("MFA_REQUIRED");
      mfaErr.mfa = body;
      setIsLoading(false);
      throw mfaErr;
    }

    if (!body?.success || !body?.data) {
      const error = new Error(body?.message || "Login failed");
      error.response = res;
      throw error;
    }

    const payload = body.data;
    const hasAccessToken = Boolean(payload.accessToken);
    const hasCookieSession =
      !hasAccessToken &&
      (payload.sessionId != null || payload.expiresIn != null);

    if (!hasAccessToken && !hasCookieSession) {
      const error = new Error(body?.message || "Login failed");
      error.response = res;
      throw error;
    }

    if (hasAccessToken) {
      storeV2AuthTokens(payload);
    } else {
      storeV2CookieSession(payload);
    }
    // PAM Guacamole token also set in applyCyberSioLoginSession (legacy cookie login)
    const pamToken = resolvePamTokenFromLogin(payload);
    if (pamToken) {
      localStorage.setItem("pam_token", pamToken);
    }
    beginSessionHydration();
    try {
      await hydrateUserFromToken(hasAccessToken ? payload.accessToken : null);
    } finally {
      endSessionHydration();
    }
    setError(null);
    setIsLoading(false);
    setLoading(false);
  };

  const finishLegacyAuthLogin = async (
    res,
    setErrorMessage,
    setError,
    setIsLoading
  ) => {
    setErrorMessage?.(res);

    if (res.status !== 200) {
      const error = new Error("Login failed");
      error.response = res;
      throw error;
    }

    const data = res.data;
    if (data?.mfaEnrollmentRequired || data?.mfaRequired) {
      const mfaErr = new Error("MFA_REQUIRED");
      mfaErr.mfa = data;
      setIsLoading(false);
      throw mfaErr;
    }

    if (!data?.user) {
      const error = new Error(data?.message || "User details unavailable");
      error.response = res;
      throw error;
    }

    applyCyberSioLoginSession(data);
    setError(null);
    setIsLoading(false);
  };

  const login = async (
    loginIdentifier,
    password,
    history,
    setIsLoading,
    setError,
    captchaValue,
    inputCaptcha,
    captchaId,
    localIP,
    setErrorMessage,
    totpCode,
    useLdap,
    ldapProviderId
  ) => {
    setError(false);
    setIsLoading(true);

    if (!assertCaptchaEntered(inputCaptcha, setError, setIsLoading)) {
      return;
    }

    const identifier = String(loginIdentifier || "").trim();
    if (!identifier || !password) {
      setIsAuthenticated(false);
      setError(true);
      setIsLoading(false);
      return;
    }

    let useLegacyRBAC = false;
    try {
      let res;
      const configuration = await fetchConfig();
      useLegacyRBAC = configuration?.USE_LEGACY_RBAC === true;
      const loginPayload = useLegacyRBAC
        ? {
          username: identifier,
          password,
          tenantSlug: "default",
          ...captchaFields(inputCaptcha, captchaId),
          ...(useLdap ? { useLdap: true, ldapProviderId } : {}),
          ...(totpCode ? { "guac-totp": totpCode } : {}),
        }
        : useLdap
          ? null
          : {
            email: identifier,
            password,
            ...captchaFields(inputCaptcha, captchaId),
          };

      if (enabled) {
        res = totpCode
          ? await pamUserLogin(
            { username: identifier, password, totpCode },
            localIP
          )
          : await pamUserLogin({ username: identifier, password }, localIP);
        setErrorMessage?.(res);
        if (!res.data?.authToken) {
          const error = new Error("Login failed");
          error.response = res;
          throw error;
        }

        const pamUser = {
          username: res.data.username,
          roles: [],
          iam_roles: [""], // so this condition becomes true
        };

        localStorage.setItem("access_token", res.data.authToken);
        localStorage.setItem("user_info", JSON.stringify(pamUser));
        localStorage.setItem("isAdmin", true);
        // localStorage.setItem("user_role", "tbpamadmin");
        localStorage.setItem("mapped_profile", JSON.stringify(null));

        setUser(pamUser);
        setUserInfo(pamUser);
        setIsAuthenticated(true);
        setIsAdmin(true);
        setIsLoading(false);
        window.location.href = "/pam";
        return;
      }

      if (useLegacyRBAC) {
        res = await userLogin(loginPayload);
        await finishLegacyAuthLogin(
          res,
          setErrorMessage,
          setError,
          setIsLoading
        );
      } else if (useLdap) {
        res = await ldapUserLogin({
          username: identifier,
          password,
          providerId: ldapProviderId,
        });
        await finishV2AuthLogin(res, setErrorMessage, setError, setIsLoading);
      } else {
        res = await userLogin(loginPayload);
        await finishV2AuthLogin(res, setErrorMessage, setError, setIsLoading);
      }
    } catch (error) {
      if (error?.message === "MFA_REQUIRED" && error?.mfa) {
        setIsLoading(false);
        throw error;
      }

      const errCode = error?.response?.data?.code;
      if (!useLegacyRBAC && errCode === "PASSWORD_EXPIRED") {
        const expiredErr = new Error("PASSWORD_EXPIRED");
        expiredErr.passwordExpired = true;
        expiredErr.response = error.response;
        setIsLoading(false);
        throw expiredErr;
      }

      const errData = error?.response?.data?.data;
      if (errData?.translatableMessage?.key === "TOTP.INFO_ENROLL_REQUIRED") {
        setIsLoading(false);
        throw error;
      }

      const lockout = error?.response?.data?.error?.lockout;
      const baseTitle =
        error?.response?.data?.error?.message ||
        error?.response?.data?.message ||
        error?.response?.data?.data?.message ||
        error?.message ||
        "Something went wrong!";
      const attemptsLeft =
        lockout?.attemptsRemaining != null
          ? `Login attempts remaining: ${lockout.attemptsRemaining}.`
          : "";
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title: attemptsLeft ? `${baseTitle} ${attemptsLeft}` : baseTitle,
        iconColor: "#ef4444",
        color: "#1f2937",
      });

      setError(true);
      setIsLoading(false);
      throw error;
    }
  };

  const requestEmailOtp = async (email, setIsLoading, setError) => {
    setError(false);
    setIsLoading(true);

    const normalizedEmail = String(email || "").trim();
    if (!normalizedEmail) {
      setError(true);
      setIsLoading(false);
      return null;
    }

    try {
      const res = await requestEmailLoginOtp({ email: normalizedEmail });
      if (res.status !== 200 && res.status !== 201) {
        throw new Error(res.data?.message || "Could not send OTP");
      }
      if (res.data?.success === false) {
        throw new Error(res.data?.message || "Could not send OTP");
      }
      const challengeId = res.data?.data?.challengeId;
      if (!challengeId) {
        throw new Error(
          res.data?.message ||
            "Email address is not registered. Please enter a registered email address."
        );
      }
      setIsLoading(false);
      return {
        challengeId,
        message: res.data?.data?.message,
        expiresIn: res.data?.data?.expiresIn,
      };
    } catch (error) {
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title:
          error?.response?.data?.message ||
          error?.message ||
          "Could not send OTP",
        iconColor: "#ef4444",
        color: "#1f2937",
      });
      setError(true);
      setIsLoading(false);
      return null;
    }
  };

  const loginWithEmailOtp = async (
    email,
    otp,
    challengeId,
    history,
    setIsLoading,
    setError,
    setErrorMessage
  ) => {
    setError(false);
    setIsLoading(true);

    const normalizedEmail = String(email || "").trim();
    const normalizedOtp = String(otp || "").trim();
    const normalizedChallengeId = String(challengeId || "").trim();
    if (!normalizedEmail || normalizedOtp.length < 6 || !normalizedChallengeId) {
      setIsAuthenticated(false);
      setError(true);
      setIsLoading(false);
      return;
    }

    try {
      const res = await userLoginWithOtp({
        email: normalizedEmail,
        otp: normalizedOtp,
        challengeId: normalizedChallengeId,
      });
      await finishV2AuthLogin(res, setErrorMessage, setError, setIsLoading);
    } catch (error) {
      if (error?.message === "MFA_REQUIRED" && error?.mfa) {
        setIsLoading(false);
        throw error;
      }
      const lockout = error?.response?.data?.error?.lockout;
      const baseTitle =
        error?.response?.data?.error?.message ||
        error?.response?.data?.message ||
        error?.response?.data?.data?.message ||
        "Something went wrong!";
      const attemptsLeft =
        lockout?.attemptsRemaining != null
          ? `Login attempts remaining: ${lockout.attemptsRemaining}.`
          : "";
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title: attemptsLeft ? `${baseTitle} ${attemptsLeft}` : baseTitle,
      });

      setError(true);
      setIsLoading(false);
      throw error;
    }
  };

  const loginROPC = async (
    username,
    password,
    history,
    setIsLoading,
    setError
  ) => {
    setError(false);
    setIsLoading(true);

    if (!!username && !!password) {
      try {
        const res = await userROPC({
          username: username,
          password: password,
        });

        const { data } = res;
        if (res.status === 200) {
          if (!data.user) {
            throw new Error("user details unavailable");
          }
          localStorage.setItem(
            "keycloakAccessToken",
            data?.keycloakAccessToken || ""
          );
          localStorage.setItem(
            "keycloakRefreshToken",
            data?.keycloakRefreshToken || ""
          );
          applyCyberSioLoginSession(data);

          setError(null);
          setIsLoading(false);

          const landingPath = getCyberSioLandingPathFromProfile(
            readStoredUserProfile()
          );
          if (typeof history === "function") {
            history(landingPath, { replace: true });
          }
        }

        if (data.code === -1) {
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: data.message,
            iconColor: "#ef4444",
            color: "#1f2937",
          });
          setError(true);
          setIsLoading(false);
          return;
        }
      } catch (error) {
        const statusCode = error?.response?.status;
        localStorage.removeItem("BACKEND_URL");
        localStorage.removeItem("PAM_LUNA_URL");

        const lockout = error?.response?.data?.error?.lockout;
        const attemptsLeft =
          lockout?.attemptsRemaining != null
            ? `Login attempts remaining: ${lockout.attemptsRemaining}.`
            : "";
        const apiMessage =
          error?.response?.data?.error?.message ||
          error?.response?.data?.message;

        if (statusCode == 401) {
          console.log("ROPC 401 error");
          const baseTitle = apiMessage || "Invalid username or password";
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: attemptsLeft ? `${baseTitle} ${attemptsLeft}` : baseTitle,
            iconColor: "#ef4444",
            color: "#1f2937",
          });
        } else if (statusCode == 400) {
          const baseTitle =
            apiMessage || "Invalid request. Please check your credentials.";
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: attemptsLeft ? `${baseTitle} ${attemptsLeft}` : baseTitle,
            iconColor: "#ef4444",
            color: "#1f2937",
          });
        } else {
          const baseTitle = apiMessage || error.message || "ROPC login failed";
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: attemptsLeft ? `${baseTitle} ${attemptsLeft}` : baseTitle,
            iconColor: "#ef4444",
            color: "#1f2937",
          });
        }
        setError(true);
        setIsLoading(false);
      }
    } else {
      setIsAuthenticated(false);
      setError(true);
      setIsLoading(false);
    }
  };
  const signUp = async (data, history) => {
    if (data) {
      try {
        const res = await userSignup(data);
        if (res.status === 201) {
          const { data } = res;
          applyCyberSioLoginSession(data);
          window.location.href = "/siem";
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "success",
            title: res.data.message,
            iconColor: "#10b981",
            color: "#1f2937",
          });
        } else {
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "warning",
            title: res.data.message,
            iconColor: "#f59e0b",
            color: "#1f2937",
          });
        }
      } catch (res) {
        Swal.fire({
          ...TOAST_ERROR_CONFIG,
          icon: "error",
          title: res,
          iconColor: "#ef4444",
          color: "#1f2937",
        });
      }
    } else {
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title: "Something went wrong",
        iconColor: "#ef4444",
        color: "#1f2937",
      });
    }
  };

  const signOut = async (history) => {
    const userId =
      user_info?.id ??
      user_info?.user_details?.user_id ??
      user?.id ??
      null;

    const keycloakRefreshToken = localStorage.getItem("keycloakRefreshToken");
    const oidcIdTokenHint =
      localStorage.getItem("keycloak_id_token") ||
      localStorage.getItem("keycloakAccessToken") ||
      undefined;
    const accessToken = localStorage.getItem("access_token");
    const tbiamRealm = localStorage.getItem("tbiam_realm") || undefined;
    const isSsoUser = resolveIsSsoUser();
    const hadTbiamSsoMarkers =
      isSsoUser ||
      Boolean(
        localStorage.getItem("keycloakRefreshToken") ||
          localStorage.getItem("keycloakAccessToken") ||
          localStorage.getItem("keycloak_id_token") ||
          tbiamRealm
      );

    let configuration = {};
    try {
      configuration = await fetchConfiguration();
    } catch (error) {
      console.error("Logout: config load failed:", error);
    }

    const backendUrl = configuration?.BACKEND_URL || localStorage.getItem("BACKEND_URL");
    const useLegacyRBAC = configuration?.USE_LEGACY_RBAC === true;
    const postLogoutRedirect = shellLoginUrl(
      configuration?.SSO_POST_LOGOUT_REDIRECT_URI
    );
    const ssoBase =
      resolveSsoBackendUrl(configuration) || backendUrl;
    const tbiamLogoutConfigured = Boolean(
      configuration?.TBIAM_LOGOUT_URL || configuration?.IAM_AUTH_URL
    );
    const needsTbiamBrowserLogout =
      tbiamLogoutConfigured || hadTbiamSsoMarkers;

    let oidcLogoutUrl = null;

    try {
      if (isSsoUser && ssoBase) {
        try {
          await axios.post(
            `${ssoBase}/api/auth/sso/tbiam/logout`,
            {
              refreshToken: keycloakRefreshToken || undefined,
              idTokenHint: oidcIdTokenHint || undefined,
              realm: tbiamRealm,
            },
            {
              headers: accessToken
                ? { Authorization: `Bearer ${accessToken}` }
                : {},
              withCredentials: true,
              timeout: 8000,
            }
          );
        } catch (error) {
          console.error("SSO logout (revoke) failed:", error);
        }
      }

      if (userId && backendUrl) {
        try {
          await axios.post(
            `${backendUrl}/v1/tbnac/create_user_activity`,
            {
              user_id: userId,
              event_type: "logout",
            },
            { timeout: 8000, withCredentials: true }
          );
        } catch (error) {
          console.error("Error logging user activity:", error);
        }
      }

      const cookieV2Session = hasV2CookieSession();

      if ((!useLegacyRBAC && (shouldCallV2Logout(accessToken) || cookieV2Session)) && backendUrl) {
        try {
          await v2AuthLogout(accessToken);
        } catch (error) {
          console.error("v2/api/auth/logout failed:", error);
        }
      }


      try {
        const logoutHeaders =
          accessToken && String(accessToken).trim()
            ? { Authorization: `Bearer ${accessToken}` }
            : {};
        await axios.post(
          `${backendUrl}/api/auth/logout`,
          {},
          {
            headers: logoutHeaders,
            withCredentials: true,
            timeout: 8000,
          }
        );
      } catch (error) {
        console.error("api/auth/logout failed:", error);
      }


      const pamToken = localStorage.getItem("pam_token");
      if (pamToken && backendUrl) {
        try {
          await axios.delete(`${backendUrl}/v1/tbpam/logout`, {
            headers: { access_token: `${pamToken}` },
          });
        } catch (error) {
          console.error("PAM logout failed:", error);
        }
      }

      if (needsTbiamBrowserLogout) {
        try {
          oidcLogoutUrl = await getTbiamLogoutUrl(
            postLogoutRedirect,
            oidcIdTokenHint,
            tbiamRealm
          );
        } catch (error) {
          console.error("TB IAM logout-url failed:", error);
        }
      }
    } finally {
      clearPersistedAuthState();
      clearInMemoryAuthState();
    }

    if (oidcLogoutUrl) {
      window.location.replace(oidcLogoutUrl);
      return;
    }

    redirectToLogin(history);
  };

  const logout = async (history) => {
    await signOut(history);
  };

  useIdleSessionTimeout({
    enabled: isAuthenticated && !loading,
    onIdleLogout: () => signOut(null),
  });

  return (
    <UserContext.Provider
      value={{
        user,
        loading,
        isAuthenticated,
        isAdmin,
        user_info,
        licenseAlerts,
        userProfile,
        setLicenseAlerts,
        siemEps,
        setSiemEps,
        login,
        requestEmailOtp,
        loginWithEmailOtp,
        loginROPC,
        logout,
        signUp,
        signOut,
        setUserProfile,
        userMappedProfile,
        setUserMappedProfile,
        applyCyberSioLoginSession,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};
