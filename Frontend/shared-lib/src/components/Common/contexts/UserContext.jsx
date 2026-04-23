import React, { createContext, useContext, useState, useEffect } from "react";
import axios from "axios";
import {
  userLogin,
  userSignup,
  userROPC,
  ssoLogout,
} from "../../../api/users/usersApi";
import Swal from "sweetalert2";
import { TOAST_ERROR_CONFIG } from "../../../config/Config";
import { fetchConfig } from "../../../config";

const UserContext = createContext();

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
};

export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [licenseAlerts, setLicenseAlerts] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(
    !!localStorage.getItem("access_token") &&
    !!localStorage.getItem("user_info")
  );
  const [isAdmin, setIsAdmin] = useState(
    localStorage.getItem("isAdmin") === "true" || false
  );
  const [user_info, setUserInfo] = useState(
    JSON.parse(localStorage.getItem("user_info"))
  );

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const hasToken = !!localStorage.getItem("access_token");
        const storedUserInfo = localStorage.getItem("user_info");
        const hasUserInfo = !!storedUserInfo;

        if (hasToken && hasUserInfo) {
          const parsed = JSON.parse(storedUserInfo);
          setUser(parsed);
          setUserInfo(parsed);
          setIsAuthenticated(true);
        } else if (hasToken) {
          // Token exists but no user info – inconsistent; clear session (calls API once)
          logout();
        }
        // If no token: already logged out, do not call logout() again (avoids multiple api/auth/logout)
      } catch (error) {
        console.error("Authentication check failed:", error);
        if (localStorage.getItem("access_token")) logout();
      } finally {
        setLoading(false);
      }
    };
    checkAuth();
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




  const login = async (
    login,
    password,
    history,
    setIsLoading,
    setError,
    captchaValue,
    inputCaptcha
  ) => {
    setError(false);
    setIsLoading(true);

    // --- CAPTCHA CHECK ---
    if (captchaValue !== inputCaptcha) {
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title: "Enter correct captcha value",
        iconColor: "#ef4444",
        color: "#1f2937",
      });
      setError(true);
      setIsLoading(false);
      return;
    }

    if (!login || !password) {
      setIsAuthenticated(false);
      setError(true);
      setIsLoading(false);
      return;
    }

    try {
      const res = await userLogin({ username: login, password });

      if (res.status !== 200) {
        throw new Error("Unexpected error");
      }

      const { data } = res;

      if (!data?.user) throw new Error("User details unavailable");

      // --- TOKEN STORAGE ---
      localStorage.setItem("access_token", data.token);
      localStorage.setItem("pam_token", data.tbpamToken);
      localStorage.setItem("refresh_token", data.refreshToken);
      localStorage.setItem("isAdmin", data.user.roles?.includes("admin"));
      localStorage.setItem("user_info", JSON.stringify(data.user));

      // --- STATE UPDATES ---
      setError(null);
      setIsLoading(false);
      setIsAuthenticated(true);
      setIsAdmin(data.user.roles?.includes("admin"));
      setUserInfo(data.user);
      setUser(data.user);

      // --- ROLE-BASED REDIRECT ---
      // redirectUserByRole(data.user.roles);
      // console.log("redirect user", redirectUser());

      // redirectUser();
    } catch (error) {
      localStorage.removeItem("BACKEND_URL");
      localStorage.removeItem("PAM_LUNA_URL");

      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title:
          error?.response?.data?.error?.message ||
          "Something went wrong! Please try again.",
        iconColor: "#ef4444",
        color: "#1f2937",
      });

      setError(true);
      setIsLoading(false);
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
          // Store all tokens from ROPC response
          localStorage.setItem("access_token", data?.token);
          localStorage.setItem("pam_token", data?.tbpamToken || "");
          localStorage.setItem("refresh_token", data?.refreshToken);
          localStorage.setItem(
            "keycloakAccessToken",
            data?.keycloakAccessToken || ""
          );
          localStorage.setItem(
            "keycloakRefreshToken",
            data?.keycloakRefreshToken || ""
          );
          localStorage.setItem("isAdmin", data?.user?.roles?.includes("admin"));
          localStorage.setItem("user_info", JSON.stringify(data?.user));
          // localStorage.setItem("board", data?.board);

          setError(null);
          setIsLoading(false);

          // Update state
          setIsAuthenticated(true);
          setIsAdmin(data?.user?.roles?.includes("admin"));
          setUserInfo(data?.user);
          setUser(data?.user);

          // Role-based redirection
          if (data?.user?.roles?.includes("tbpamadmin")) {
            window.location.href = "/pam";
          } else if (data?.user?.roles?.includes("tbpamauditer")) {
            window.location.href = "/pam/session-list";
          } else if (data?.user?.roles?.includes("tbpamuser")) {
            window.location.href = "/pam/workbench";
          } else {
            window.location.href = "/siem/dashboard";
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

        if (statusCode == 401) {
          console.log("ROPC 401 error");
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: "Invalid username or password",
            iconColor: "#ef4444",
            color: "#1f2937",
          });
        } else if (statusCode == 400) {
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: "Invalid request. Please check your credentials.",
            iconColor: "#ef4444",
            color: "#1f2937",
          });
        } else {
          Swal.fire({
            ...TOAST_ERROR_CONFIG,
            icon: "error",
            title: error.message || "ROPC login failed",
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
          localStorage.setItem("access_token", data?.token);
          localStorage.setItem("isAdmin", data?.user?.roles?.includes("admin"));
          localStorage.setItem("user_info", JSON.stringify(data?.user));
          setIsAuthenticated(true);
          setIsAdmin(data?.user?.roles?.includes("admin"));
          setUserInfo(data?.user);
          setUser(data?.user);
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
    const userInfo = JSON.parse(localStorage.getItem("user_info"));
    const userId = userInfo ? userInfo?.user_details?.user_id : null;
    const configuration = await fetchConfiguration();

    // Get Keycloak refresh token for SSO logout
    const keycloakRefreshToken = localStorage.getItem("keycloakRefreshToken");

    // Call SSO logout endpoint if Keycloak refresh token exists
    if (keycloakRefreshToken) {
      try {
        await axios.post(
          `${configuration?.BACKEND_URL}/api/auth/sso/tbiam/logout`,
          {
            refreshToken: keycloakRefreshToken,
          },
          {
            headers: {
              "Content-Type": "application/json",
            },
          }
        );
        localStorage.removeItem("keycloakAccessToken");
        localStorage.removeItem("keycloakRefreshToken");
      } catch (error) {
        console.error("SSO logout failed:", error);
        // Continue with local logout even if SSO logout fails
      }
    }

    if (userId) {
      try {
        await axios.post(
          `${configuration?.BACKEND_URL}/v1/tbnac/create_user_activity`,
          {
            user_id: userId,
            event_type: "logout", // Define the event type as 'logout'
          }
        );
      } catch (error) {
        console.error("Error logging user activity:", error);
      }
    }

    // Attempt SSO logout (Keycloak)
    if (keycloakRefreshToken) {
      try {
        await ssoLogout(keycloakRefreshToken);
      } catch (error) {
        console.error("SSO logout failed:", error?.message || error);
      }
    }

    try {
      const accessToken = localStorage.getItem("access_token");
      await axios.post(
        `${configuration?.BACKEND_URL}/api/auth/logout`,
        {},
        {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );
    } catch (error) {
      console.error("Error logging user activity:", error);
    }


    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("BACKEND_URL");
    localStorage.removeItem("PAM_LUNA_URL");
    localStorage.removeItem("pam_token");
    localStorage.removeItem("isAdmin");
    localStorage.removeItem("user_info");
    localStorage.removeItem("board");
    // localStorage.removeItem("keycloakAccessToken");
    // localStorage.removeItem("keycloakRefreshToken");

    // Update state
    setIsAuthenticated(false);
    setIsAdmin(false);
    setUserInfo(null);
    setUser(null);

    // window.location.href = "/login";
    history?.push("/login");
  };

  const logout = () => {
    signOut();
  };

  return (
    <UserContext.Provider
      value={{
        user,
        loading,
        isAuthenticated,
        isAdmin,
        user_info,
        licenseAlerts,
        setLicenseAlerts,
        login,
        loginROPC,
        logout,
        signUp,
        signOut,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};
