import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ReloadIcon,
  LockClosedIcon,
  PersonIcon,
  EnvelopeClosedIcon,
  InfoCircledIcon,
} from "@radix-ui/react-icons";
import {
  fetchCaptcha,
  tb_logo,
  FormInput,
  useSharedUser,
  Footer,
  getTbiamRealms,
  getTbiamAuthUrl,
  getLdapProviders,
  mfaFetchEnrollment,
  mfaVerifyEnrollment,
  mfaVerifyLogin,
} from "@tb/cybersio-platform-shared";
import loginBg from "../../../public/login_bg2.png";
 
function Login(props) {
  const { login, requestEmailOtp, loginWithEmailOtp, applyCyberSioLoginSession } =
    useSharedUser();
  const navigate = useNavigate();
  const location = useLocation();
  const [captchaImagePng, setCaptchaImagePng] = useState("");
  const [captchaImagePng, setCaptchaImagePng] = useState("");
  const [captchaId, setCaptchaId] = useState("");
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [inputCaptcha, setInputCaptcha] = useState("");
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [isSsoLoading, setIsSsoLoading] = useState(false);
  const [loginError, setError] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [loginValue, setLoginValue] = useState("");
  const [passwordValue, setPasswordValue] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const isPam = localStorage.getItem("isPam")
  const [localIP, setLocalIP] = useState(null)
  const [_, setLoading] = useState(false)
  const [showTotpModal, setShowTotpModal] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [totpValue, setTotpValue] = useState("")
  const [totpData, setTotpData] = useState(null);
  const [totpError, setTotpError] = useState("");
  const [hideQr, setHideQr] = useState(false);
  const [cybersioMfaMode, setCybersioMfaMode] = useState(null);
  const [cybersioMfaPurpose, setCybersioMfaPurpose] = useState(null);
  const [cybersioMfaToken, setCybersioMfaToken] = useState("");
  const [cybersioMfaQr, setCybersioMfaQr] = useState("");
  const [cybersioMfaOtp, setCybersioMfaOtp] = useState("");
  const [cybersioMfaError, setCybersioMfaError] = useState("");
  const [useLdap, setUseLdap] = useState(false);
  const [ldapProviders, setLdapProviders] = useState([]);
  const [selectedLdapProvider, setSelectedLdapProvider] = useState("");
  const [ldapProvidersLoading, setLdapProvidersLoading] = useState(false);
  const [ldapProvidersError, setLdapProvidersError] = useState(null);
  /** @type {'password' | 'otp'} */
  const [authMode, setAuthMode] = useState("password");
  const [otpSent, setOtpSent] = useState(false);
  const [emailOtpValue, setEmailOtpValue] = useState("");
  const [otpInfoMessage, setOtpInfoMessage] = useState("");
  const [otpChallengeId, setOtpChallengeId] = useState("");
 
  const isPrivateIP = (ip) => {
    if (!ip) return false
    if (ip.startsWith('192.168.')) return true
    if (ip.startsWith('10.')) return true
    if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)) return true
    return false
  }
 
  const getLocalIP = () => {
    return new Promise(async (resolve, reject) => {
      try {
        let stream = null
        try {
          // Create a silent audio track (won't ask for permission in most browsers)
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false
            },
            video: false
          })
        } catch (mediaError) {
          console.warn('⚠️ Could not get media stream, trying without:', mediaError.message)
        }
 
        const config = {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' }
          ]
        }
 
        const pc = new RTCPeerConnection(config)
 
        // Add audio track if we got it (triggers better ICE gathering)
        if (stream) {
          stream.getTracks().forEach(track => {
            pc.addTrack(track, stream)
          })
        } else {
          // Fallback: create data channel
          pc.createDataChannel('')
        }
 
        const privateIPs = new Set()
        let resolved = false
 
        pc.onicecandidate = (event) => {
          if (!event || !event.candidate || !event.candidate.candidate) {
            return
          }
 
          const candidate = event.candidate.candidate
          console.log('ICE Candidate:', candidate)
 
          const ipRegex = /([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})/g
          const matches = candidate.match(ipRegex)
 
          if (matches) {
            matches.forEach(ip => {
              if (isPrivateIP(ip)) {
                privateIPs.add(ip)
 
                if (!resolved) {
                  resolved = true
 
                  // Stop media stream
                  if (stream) {
                    stream.getTracks().forEach(track => track.stop())
                  }
 
                  pc.close()
                  resolve(ip)
                }
              }
            })
          }
        }
 
        pc.onicegatheringstatechange = () => {
 
          if (pc.iceGatheringState === 'complete' && !resolved) {
            if (privateIPs.size > 0) {
              resolved = true
 
              if (stream) {
                stream.getTracks().forEach(track => track.stop())
              }
 
              pc.close()
              resolve(Array.from(privateIPs)[0])
            }
          }
        }
 
        // Create offer to start ICE gathering
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
 
        // Timeout
        setTimeout(() => {
          if (!resolved) {
            if (stream) {
              stream.getTracks().forEach(track => track.stop())
            }
 
            if (privateIPs.size > 0) {
              resolved = true
              pc.close()
              resolve(Array.from(privateIPs)[0])
            } else {
              pc.close()
              reject(new Error('No private IP found'))
            }
          }
        }, 5000)
 
      } catch (error) {
        console.error('Error in getLocalIP:', error)
        reject(error)
      }
    })
  }
 
 
 
  const detectIPs = async () => {
    setLoading(true)
 
    try {
      // Get local IP
      const local = await getLocalIP()
      setLocalIP(local)
 
 
 
    } catch (error) {
      console.log(error)
    } finally {
      setLoading(false)
    }
  }
 
  useEffect(() => {
    detectIPs()
  }, [])
 
 
 
  const [realms, setRealms] = useState([]);
  /** Default `master` so SSO works even if the realms API fails or returns []. */
  const [selectedRealm, setSelectedRealm] = useState("master");
  const [realmsLoading, setRealmsLoading] = useState(false);
  const [realmsError, setRealmsError] = useState(null);
 
  const loadCaptcha = async () => {
    try {
      setCaptchaLoading(true);
      const { imagePng, captchaId: id } = await fetchCaptcha();
      const { imagePng, captchaId: id } = await fetchCaptcha();
      setCaptchaId(id || "");
      setCaptchaImagePng(imagePng || "");
      setCaptchaImagePng(imagePng || "");
      setInputCaptcha("");
    } catch (err) {
      console.error("Failed to load captcha:", err);
    } finally {
      setCaptchaLoading(false);
    }
  };

  useEffect(() => {
    loadCaptcha();
  }, []);

  useEffect(() => {
    if (loginError) {
      loadCaptcha();
    }
  }, [loginError]);
 
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("sso_error")) {
      setError("Sign-in could not be completed. Try again or contact support.");
    }
  }, [location.search]);
 
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setRealmsLoading(true);
        setRealmsError(null);
        const list = await getTbiamRealms();
        if (cancelled) return;
        setRealms(Array.isArray(list) ? list : []);
        if (list && list.length > 0) {
          setSelectedRealm(String(list[0]));
        }
      } catch (e) {
        if (!cancelled) {
          setRealmsError(
            "Could not load realms — you can still sign in with SSO using the realm below (default: master)."
          );
          setRealms([]);
        }
      } finally {
        if (!cancelled) setRealmsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!useLdap) {
      setLdapProviders([]);
      setSelectedLdapProvider("");
      setLdapProvidersError(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLdapProvidersLoading(true);
        setLdapProvidersError(null);
        const data = await getLdapProviders();
        if (cancelled) return;
        const providers = Array.isArray(data?.providers) ? data.providers : [];
        setLdapProviders(providers);
        if (providers.length > 0) {
          setSelectedLdapProvider(String(providers[0].id || providers[0].value || ""));
        } else {
          setSelectedLdapProvider("");
          setLdapProvidersError("No Active Directory providers are configured.");
        }
      } catch (e) {
        if (!cancelled) {
          setLdapProviders([]);
          setSelectedLdapProvider("");
          setLdapProvidersError("Could not load Active Directory providers.");
        }
      } finally {
        if (!cancelled) setLdapProvidersLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [useLdap]);

  // Handle input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === "email" || name === "username") {
      setLoginValue(value);
    } else if (name === "password") {
      setPasswordValue(value?.trim());
    } else if (name === "captchaInput") {
      setInputCaptcha(value);
    }
    else if (name === 'totpValue') {
      setTotpValue(value);
    } else if (name === "emailOtp") {
      setEmailOtpValue(value.replace(/\D/g, "").slice(0, 6));
    }
  };

  const switchAuthMode = (mode) => {
    setAuthMode(mode);
    setOtpSent(false);
    setEmailOtpValue("");
    setOtpInfoMessage("");
    setOtpChallengeId("");
    if (mode === "otp") {
      setPasswordValue("");
    }
  };

  useEffect(() => {
    if (useLdap && authMode === "otp") {
      switchAuthMode("password");
    }
  }, [useLdap, authMode]);
 
  // Refresh captcha
  const refreshCaptcha = () => {
    loadCaptcha();
  };
 
  const openCybersioMfaEnrollment = async (mfaToken, mfaPurpose = "enroll") => {
    setCybersioMfaMode("enroll");
    setCybersioMfaPurpose(mfaPurpose || "enroll");
    setCybersioMfaToken(mfaToken);
    setCybersioMfaError("");
    setCybersioMfaOtp("");
    try {
      const res = await mfaFetchEnrollment(mfaToken);
      setCybersioMfaQr(res.data?.qrCode || "");
    } catch (error) {
      setCybersioMfaError(
        error?.response?.data?.message || "Failed to load MFA enrollment"
      );
    }
  };
 
  const openCybersioMfaVerify = (mfaToken) => {
    setCybersioMfaMode("verify");
    setCybersioMfaPurpose(cybersioMfaPurpose || "login");
    setCybersioMfaToken(mfaToken);
    setCybersioMfaError("");
    setCybersioMfaOtp("");
    setCybersioMfaQr("");
  };

  const completeCybersioMfa = async () => {
    if (!cybersioMfaToken || cybersioMfaOtp.length !== 6) return;
    setCybersioMfaError("");
    setIsLoginLoading(true);
    try {
      const verifyMfa =
        cybersioMfaMode === "enroll" ? mfaVerifyEnrollment : mfaVerifyLogin;
      const res = await verifyMfa(cybersioMfaToken, cybersioMfaOtp);
      applyCyberSioLoginSession(res.data);
      setCybersioMfaMode(null);
      setCybersioMfaPurpose(null);
      setCybersioMfaToken("");
      setCybersioMfaOtp("");
      setIsLoginLoading(false);
      // navigate("/siem/dashboard");
    } catch (error) {
      const errorCode = error?.response?.data?.code;
      const errorMessage =
        error?.response?.data?.message || "Invalid authentication code";

      if (errorCode === "MFA_CHALLENGE_EXPIRED") {
        setCybersioMfaError(
          "MFA session expired. Please sign in again with your password."
        );
        setCybersioMfaMode(null);
        setCybersioMfaPurpose(null);
        setCybersioMfaToken("");
        setCybersioMfaQr("");
        setCybersioMfaOtp("");
      } else {
        setCybersioMfaError(errorMessage);
        setCybersioMfaOtp("");
      }
      setIsLoginLoading(false);
    }
  };

  const handleSendEmailOtp = async () => {
    setError(null);
    setOtpInfoMessage("");
    const result = await requestEmailOtp(loginValue, setIsLoginLoading, setError);
    if (result?.challengeId) {
      setOtpChallengeId(result.challengeId);
      setOtpSent(true);
      setEmailOtpValue("");
      setOtpInfoMessage(
        result.message || "We sent a one-time code to your email."
      );
    }
  };

  const handleOtpLogin = async () => {
    try {
      await loginWithEmailOtp(
        loginValue,
        emailOtpValue,
        otpChallengeId,
        navigate,
        setIsLoginLoading,
        setError,
        setErrorMessage
      );
    } catch (error) {
      if (error?.message === "MFA_REQUIRED" && error?.mfa) {
        setIsLoginLoading(false);
        if (error.mfa.mfaEnrollmentRequired) {
          await openCybersioMfaEnrollment(
            error.mfa.mfaToken,
            error.mfa.mfaPurpose || "enroll"
          );
          return;
        }
        if (error.mfa.mfaRequired) {
          openCybersioMfaVerify(error.mfa.mfaToken);
        }
      }
    }
  };

  const handleLogin = async () => {
    if (useLdap && !selectedLdapProvider) {
      setError("Select an Active Directory provider to continue.");
      return;
    }
    if (authMode === "otp") {
      if (!otpSent) {
        await handleSendEmailOtp();
        return;
      }
      await handleOtpLogin();
      return;
    }
    try {
    
      await login(
        loginValue,
        passwordValue,
        navigate,
        setIsLoginLoading,
        setError,
        null,
        inputCaptcha,
        captchaId,
        localIP,
        setErrorMessage,
        hideQr ? totpValue : undefined,
        useLdap,
        useLdap ? selectedLdapProvider : undefined
      );
 
    } catch (error) {
      if (error?.passwordExpired || error?.message === "PASSWORD_EXPIRED") {
        setIsLoginLoading(false);
        navigate("/forgot-password", { state: { email: loginValue, expired: true } });
        return;
      }
      if (error?.message === "MFA_REQUIRED" && error?.mfa) {
        setIsLoginLoading(false);
        if (error.mfa.mfaEnrollmentRequired) {
          await openCybersioMfaEnrollment(
            error.mfa.mfaToken,
            error.mfa.mfaPurpose || "enroll"
          );
          return;
        }
        if (error.mfa.mfaRequired) {
          openCybersioMfaVerify(
            error.mfa.mfaToken,
            error.mfa.mfaPurpose || "login"
          );
          return;
        }
      }
 
      console.error("Login error:", error);
 
      const errData = error?.response?.data?.data;
      console.log(errData)
      if (
        errData?.translatableMessage?.key === "TOTP.INFO_ENROLL_REQUIRED"
      ) {
        console.log(errData?.translatableMessage?.key)
        const totpInfo = errData.expected?.[0];
        setShowTotpModal(true);
        setTotpData(totpInfo);
        return;
      }
      else if (errData?.translatableMessage?.key === "TOTP.INFO_CODE_REQUIRED") {
        setHideQr(true)
        setIsLoginLoading(false);
      }
 
      setError("Login failed. Please try again.");
      setIsLoginLoading(false);
    }
  };
 
  const handleVerifyTotp = async () => {
    try {
      setTotpError("");
 
 
      await login(
        loginValue,
        passwordValue,
        navigate,
        setIsLoginLoading,
        setError,
        null,
        inputCaptcha,
        captchaId,
        localIP,
        setErrorMessage,
        totpCode,
        useLdap,
        useLdap ? selectedLdapProvider : undefined
      );
 
      setShowTotpModal(false);
      setHideQr(false);
 
    } catch (err) {
      setTotpError("Invalid authentication code");
    }
  };
 
 
  const handleTbiamSsoLogin = async () => {
    if (!selectedRealm) {
      setError("Select a realm to continue with SSO.");
      return;
    }
    try {
      setIsSsoLoading(true);
      setError(null);
      try {
        localStorage.setItem("tbiam_realm", String(selectedRealm).trim());
      } catch (storageError) {
        console.error("Failed to persist selected realm:", storageError);
      }
      // redirect_uri comes from microfrontends.json (SSO_OAUTH_REDIRECT_URI / IAM_REDIRECT_URI) via shared authIntegration — do not use process.env here (not defined in all browser bundles).
      const authUrl = await getTbiamAuthUrl(selectedRealm, undefined);
      window.location.href = authUrl;
    } catch (error) {
      console.error("TB IAM SSO redirect error:", error);
      setError("SSO login failed. Please try again.");
      setIsSsoLoading(false);
    }
  };

  const isFormDisabled = isLoginLoading || isSsoLoading;
  const disabledFieldClass =
    "disabled:cursor-not-allowed disabled:bg-gray-800/40 disabled:text-gray-500 disabled:border-gray-700";
  const showPasswordCaptchaFlow = authMode === "password" || useLdap;

  return (
    <>
      <div
        className="min-h-screen flex items-center justify-center p-2 bg-cover bg-center bg-no-repeat relative"
        style={{
          backgroundImage: `url(${loginBg})`,
          backgroundColor: "#00272c", // Fallback color
          // zoom: 0.8
        }}
      >
        {/* Optional overlay for better readability */}
        <div className="absolute inset-0 bg-opacity-10 pointer-events-none" />
 
        <div className="w-full max-w-sm relative z-10">
          <div className="bg-gray-900 bg-opacity-95 backdrop-blur-md rounded-2xl shadow-xl border border-gray-700 overflow-hidden transition-all">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-500 to-blue-700 px-2 py-2 text-center">
              <div className="flex justify-center mb-2">
                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center">
                  <img src={tb_logo} alt="Logo" className="w-6 h-6 mr-2" />
                </div>
              </div>
              <h1 className="text-xl font-bold text-white mb-1">CyberSIO</h1>
              <p className="text-blue-100 text-sm">
                Build Together | Build Smarter
              </p>
            </div>
 
            {/* Removed login type toggle: SSO button will trigger ROPC */}
 
            {/* Form */}
            <div className="px-7 py-4">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLogin();
                }}
              >
                {/* Login with AD toggle */}
                <div className="flex items-center justify-between rounded-lg border border-gray-700 bg-gray-800/50 px-3 py-2">
                  <label
                    htmlFor="login-with-ad"
                    className="text-sm font-medium text-gray-200 cursor-pointer select-none"
                  >
                    Login with Active Directory
                  </label>
                  <button
                    id="login-with-ad"
                    type="button"
                    role="switch"
                    aria-checked={useLdap}
                    disabled={isFormDisabled}
                    onClick={() => setUseLdap((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-900 disabled:cursor-not-allowed disabled:opacity-50 ${
                      useLdap ? "bg-blue-600" : "bg-gray-600"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${
                        useLdap ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {!useLdap && (
                  <div className="relative flex rounded-lg border border-gray-700 bg-gray-800/50 p-1">
                    <button
                      type="button"
                      disabled={isFormDisabled}
                      onClick={() => switchAuthMode("password")}
                      className={`relative z-10 flex-1 rounded-md px-2 py-2 text-xs font-medium transition-colors duration-300 ${
                        authMode === "password"
                          ? "text-white"
                          : "text-gray-400 hover:text-gray-200"
                      }`}
                    >
                      Sign in with password
                    </button>
                    <button
                      type="button"
                      disabled={isFormDisabled}
                      onClick={() => switchAuthMode("otp")}
                      className={`relative z-10 flex-1 rounded-md px-2 py-2 text-xs font-medium transition-colors duration-300 ${
                        authMode === "otp"
                          ? "text-white"
                          : "text-gray-400 hover:text-gray-200"
                      }`}
                    >
                      Sign in with OTP
                    </button>
                    <span
                      aria-hidden
                      className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-md bg-blue-600 shadow transition-transform duration-300 ease-out ${
                        authMode === "otp" ? "translate-x-[calc(100%+4px)]" : "translate-x-1"
                      }`}
                    />
                  </div>
                )}

                {useLdap && (
                  <div className="space-y-2">
                    <label
                      htmlFor="ldap-provider"
                      className="block text-sm font-medium text-gray-200 dark:text-gray-300"
                    >
                      AD Provider
                      <span className="text-red-400 ml-1">*</span>
                    </label>
                    {ldapProvidersLoading ? (
                      <div className="w-full rounded-lg border border-gray-600 bg-gray-800/50 px-3 py-2 text-sm text-gray-400">
                        Loading providers…
                      </div>
                    ) : ldapProviders.length > 0 ? (
                      <select
                        id="ldap-provider"
                        name="ldapProvider"
                        value={selectedLdapProvider}
                        onChange={(e) => setSelectedLdapProvider(e.target.value)}
                        disabled={isFormDisabled}
                        required
                        className={`w-full rounded-lg border border-gray-600 bg-gray-800/80 px-3 py-2 text-sm text-gray-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${disabledFieldClass}`}
                      >
                        {ldapProviders.map((provider) => {
                          const providerId = String(provider.id || provider.value);
                          const providerLabel = provider.label || provider.name || providerId;
                          return (
                            <option key={providerId} value={providerId}>
                              {providerLabel}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <div className="w-full rounded-lg border border-gray-600 bg-gray-800/50 px-3 py-2 text-sm text-gray-400">
                        No providers available
                      </div>
                    )}
                    {ldapProvidersError && (
                      <p className="text-xs text-amber-400">{ldapProvidersError}</p>
                    )}
                  </div>
                )}

                {/* Email / username */}
                <div className="space-y-2">
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-medium text-gray-200 dark:text-gray-300"
                  >
                    {useLdap ? "Username" : "Email"}
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <FormInput
                    id="login-email"
                    name={useLdap ? "username" : "email"}
                    type={useLdap ? "text" : "email"}
                    placeholder={useLdap ? "Enter your username" : "Enter your email"}
                    value={loginValue}
                    onChange={handleInputChange}
                    required
                    icon={useLdap ? PersonIcon : EnvelopeClosedIcon}
                    size="sm"
                    autoComplete={useLdap ? "username" : "email"}
                    disabled={isFormDisabled}
                    className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                  />
                </div>

                {showPasswordCaptchaFlow && (
                  <div className="space-y-2">
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-medium text-gray-200 dark:text-gray-300"
                    >
                      Password
                      <span className="text-red-400 ml-1">*</span>
                    </label>
                    <FormInput
                      id="login-password"
                      name="password"
                      placeholder="Enter your password"
                      value={passwordValue}
                      onChange={handleInputChange}
                      required
                      icon={LockClosedIcon}
                      size="sm"
                      showPasswordToggle
                      showPassword={showPassword}
                      onTogglePassword={() => setShowPassword(!showPassword)}
                      autoComplete="current-password"
                      disabled={isFormDisabled}
                      className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                    />
                    {!useLdap ? (
                      <p className="text-right text-xs">
                        <Link to="/forgot-password" className="text-sky-400 hover:underline">
                          Forgot password?
                        </Link>
                      </p>
                    ) : null}
                  </div>
                )}

                {authMode === "otp" && !useLdap && (
                  <div className="space-y-2">
                    {otpSent ? (
                      <>
                        {otpInfoMessage ? (
                          <p className="text-xs text-blue-300 leading-snug">
                            {otpInfoMessage}
                          </p>
                        ) : null}
                        <label
                          htmlFor="login-email-otp"
                          className="block text-sm font-medium text-gray-200"
                        >
                          One-time code
                          <span className="text-red-400 ml-1">*</span>
                        </label>
                        <FormInput
                          id="login-email-otp"
                          name="emailOtp"
                          type="text"
                          inputMode="numeric"
                          placeholder="6-digit code"
                          value={emailOtpValue}
                          onChange={handleInputChange}
                          required
                          size="sm"
                          maxLength={6}
                          disabled={isFormDisabled}
                          className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                        />
                        <button
                          type="button"
                          onClick={handleSendEmailOtp}
                          disabled={isFormDisabled || !loginValue.trim()}
                          className="text-xs text-blue-300 hover:text-blue-200 disabled:text-gray-500"
                        >
                          Resend code
                        </button>
                      </>
                    ) : (
                      <p className="text-xs text-gray-400 leading-snug">
                        {otpInfoMessage ||
                          "We\u2019ll email you a one-time sign-in code."}
                      </p>
                    )}
                  </div>
                )}
 
                {showPasswordCaptchaFlow && (
                <div className="space-y-2">
                  <label
                    htmlFor="login-captcha"
                    className="block text-sm font-medium text-gray-200"
                  >
                    Security Verification
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <div className="flex items-center gap-2 mb-2">
                    <div
                      className={`flex-1 rounded-md border overflow-hidden h-10 flex items-center justify-center bg-black px-2 ${
                      className={`flex-1 rounded-md border overflow-hidden h-10 flex items-center justify-center bg-black px-2 ${
                        isFormDisabled
                          ? "border-gray-700 opacity-60"
                          : "border-gray-600"
                          : "border-gray-600"
                      }`}
                    >
                      {captchaLoading ? (
                        <span className="text-xs text-gray-400">Loading…</span>
                      ) : captchaImagePng ? (
                        <img
                          key={captchaId || captchaImagePng.slice(0, 32)}
                          src={`data:image/png;base64,${captchaImagePng}`}
                          alt="Captcha"
                          className="h-8 w-full object-contain select-none"
                          draggable={false}
                        />
                        <span className="text-xs text-gray-400">Loading…</span>
                      ) : captchaImagePng ? (
                        <img
                          key={captchaId || captchaImagePng.slice(0, 32)}
                          src={`data:image/png;base64,${captchaImagePng}`}
                          alt="Captcha"
                          className="h-8 w-full object-contain select-none"
                          draggable={false}
                        />
                      ) : (
                        <span className="text-xs text-gray-400">Captcha unavailable</span>
                        <span className="text-xs text-gray-400">Captcha unavailable</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={refreshCaptcha}
                      disabled={isFormDisabled || captchaLoading}
                      className="p-2 text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded-lg transition-colors disabled:cursor-not-allowed disabled:text-gray-600 disabled:hover:bg-transparent"
                      title="Refresh captcha"
                    >
                      <ReloadIcon className="w-5 h-5" />
                    </button>
                  </div>
                  <FormInput
                    id="login-captcha"
                    name="captchaInput"
                    type="text"
                    placeholder="Enter the characters shown"
                    placeholder="Enter the characters shown"
                    value={inputCaptcha}
                    onChange={handleInputChange}
                    required
                    size="sm"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={isFormDisabled}
                    className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                  />
                  {
                    hideQr && <>
                      <label className="block text-sm font-medium text-gray-200">
                        Multi Factor Code
                        <span className="text-red-400 ml-1">*</span>
                      </label>
                      <FormInput
                        name="totpValue"
                        type="number"
                        placeholder="Enter the totpvalue"
                        value={totpValue}
                        onWheel={(e) => {
                          e.preventDefault();
                          e.target.blur();
                        }}
                        onChange={handleInputChange}
                        required
                        size="sm"
                        disabled={isFormDisabled}
                        className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                      />
                    </>
                  }
                </div>
                )}

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={
                    isLoginLoading ||
                    isSsoLoading ||
                    loginValue.length === 0 ||
                    (useLdap && !selectedLdapProvider) ||
                    (showPasswordCaptchaFlow &&
                      (inputCaptcha.length === 0 || passwordValue.length === 0)) ||
                    (authMode === "otp" &&
                      !useLdap &&
                      otpSent &&
                      emailOtpValue.length < 6)
                  }
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2 px-3 rounded-lg transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed min-h-[40px] text-sm"
                >
                  {isLoginLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                      Signing in...
                    </div>
                  ) : authMode === "otp" && !useLdap && !otpSent ? (
                    "Send OTP"
                  ) : authMode === "otp" && !useLdap ? (
                    "Verify & sign in"
                  ) : (
                    "Sign In"
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPasswordResetOpen(true);
                    setResetError("");
                    setResetErrorCode("");
                    setLoginSuccessMessage("");
                    setShowResetNewPassword(false);
                  }}
                  className="w-full text-sm text-blue-400 hover:text-blue-300 mt-2"
                >
                  Forgot password?
                </button>
 
                {/* {!isPam && */}
                  <>
                    {/* Divider and SSO Button (ROPC) */}
 
                    <div className="relative my-6">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-gray-600"></div>
                      </div>
                      <div className="relative flex justify-center text-sm">
                        <span className="px-2 bg-gray-900 text-gray-400">
                          Or continue with
                        </span>
                      </div>
                    </div>

                <div className="space-y-2">
                  <label
                    htmlFor="tbiam-sso-realm"
                    className="block text-sm font-medium text-gray-200 dark:text-gray-300"
                  >
                    Realm
                  </label>
                  {realmsLoading ? (
                    <div className="w-full rounded-lg border border-gray-600 bg-gray-800/50 px-3 py-2 text-sm text-gray-400">
                      Loading realms…
                    </div>
                  ) : realms.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <select
                        id="tbiam-sso-realm"
                        name="realm"
                        value={selectedRealm}
                        onChange={(e) => setSelectedRealm(e.target.value)}
                        disabled={isFormDisabled}
                        className={`w-full rounded-lg border border-gray-600 bg-gray-800/80 px-3 py-2 text-sm text-gray-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${disabledFieldClass}`}
                      >
                        {realms.map((r) => (
                          <option key={String(r)} value={String(r)}>
                            {String(r)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isFormDisabled}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-600 bg-gray-800/80 text-blue-300 hover:text-blue-200 hover:border-blue-500 transition-colors disabled:cursor-not-allowed disabled:text-gray-600 disabled:border-gray-700 disabled:hover:border-gray-700 disabled:hover:text-gray-600"
                        title="Select your organization/department before continuing with SSO."
                        aria-label="Help: Select your organization realm before continuing with SSO."
                      >
                        <InfoCircledIcon className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        id="tbiam-sso-realm"
                        name="realm"
                        type="text"
                        value={selectedRealm}
                        onChange={(e) => setSelectedRealm(e.target.value)}
                        disabled={isFormDisabled}
                        placeholder="e.g. master"
                        autoComplete="off"
                        className={`w-full rounded-lg border border-gray-600 bg-gray-800/80 px-3 py-2 text-sm text-gray-100 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${disabledFieldClass}`}
                      />
                      <button
                        type="button"
                        disabled={isFormDisabled}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-600 bg-gray-800/80 text-blue-300 hover:text-blue-200 hover:border-blue-500 transition-colors disabled:cursor-not-allowed disabled:text-gray-600 disabled:border-gray-700 disabled:hover:border-gray-700 disabled:hover:text-gray-600"
                        title="Enter your organization realm before continuing with SSO."
                        aria-label="Help: Enter your organization realm before continuing with SSO."
                      >
                        <InfoCircledIcon className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  <p className="text-xs text-gray-400">
                    Use your organization realm for SSO access.
                  </p>
                  {realmsError && (
                    <p className="text-xs text-amber-400">{realmsError}</p>
                  )}
                </div>
 
                <button
                  type="button"
                  onClick={handleTbiamSsoLogin}
                  disabled={isLoginLoading || isSsoLoading || !String(selectedRealm).trim()}
                  className="w-full border border-blue-500/80 bg-transparent hover:bg-blue-600/20 text-blue-100 font-medium py-2 px-3 rounded-lg transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-900 disabled:cursor-not-allowed disabled:border-gray-700 disabled:text-gray-500 disabled:hover:bg-transparent min-h-[40px] text-sm relative z-20"
                >
                  {isSsoLoading ? (
                    <span className="inline-flex items-center justify-center gap-2">
                      <span className="inline-block h-4 w-4 border-2 border-blue-300 border-t-transparent rounded-full animate-spin" />
                      Redirecting…
                    </span>
                  ) : (
                    "Login with SSO"
                  )}
                </button>
                  </>
                {/* } */}
              </form>
            </div>
          </div>
 
          {/* Footer */}
          {/* <div className="text-center mt-4">
            <p className="text-xs text-gray-500">
              © {new Date().getFullYear()}, TechBridge Consultancy Service LLP. All Rights Reserved.
            </p>
          </div> */}
          <Footer />
        </div>
      </div>
      {showTotpModal && (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-[400px] text-center">
 
            <h2 className="text-lg text-black font-semibold mb-2">
              Multi-factor authentication enabled
            </h2>
 
            <>
              <p className="text-sm text-gray-600 mb-4">
                Scan the QR code using Authenticator App
              </p>
 
              <img
                src={totpData.qrCode}
                alt="QR Code"
                className="mx-auto mb-4 w-48 h-48"
              />
            </>
 
 
            {/* INPUT */}
            <input
              type="text"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="Enter 6-digit code"
              className="w-full border p-2 rounded mb-2 text-center text-black"
            />
 
            {totpError && (
              <p className="text-red-500 text-sm mb-2">{totpError}</p>
            )}
 
            {/* BUTTONS */}
            <div className="flex gap-2">
              <button
                onClick={() => { setShowTotpModal(false); setTotpCode("") }}
                className="flex-1 bg-gray-400 text-white py-2 rounded"
              >
                Cancel
              </button>
 
              <button
                onClick={handleVerifyTotp}
                disabled={totpCode.length !== 6}
                className="flex-1 bg-blue-600 text-white py-2 rounded"
              >
                Continue
              </button>
            </div>
 
          </div>
        </div>
      )}
      {passwordResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-md text-gray-900">
            <h3 className="text-lg font-semibold mb-2">Reset password</h3>
            <p className="text-sm text-gray-600 mb-4">
              You will receive a one-time code to your registered address.
            </p>
            {resetStep === "request" ? (
              <>
                <label className="block text-sm font-medium mb-1">Email</label>
                <input
                  type="email"
                  className="w-full border rounded px-3 py-2 mb-3"
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  placeholder="you@company.com"
                  autoComplete="email"
                />
                {resetError && (
                  <p className={resetErrorClassName} role="alert">{resetError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="flex-1 bg-gray-200 py-2 rounded"
                    onClick={closePasswordResetModal}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="flex-1 bg-blue-600 text-white py-2 rounded disabled:opacity-50"
                    disabled={resetBusy || !resetIdentifier.trim()}
                    onClick={requestPasswordReset}
                  >
                    {resetBusy ? "Sending…" : "Send code"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="block text-sm font-medium mb-1">6-digit code</label>
                <input
                  className="w-full border rounded px-3 py-2 mb-3"
                  value={resetOtp}
                  onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
                <label className="block text-sm font-medium mb-1">New password</label>
                <div className="relative mb-3">
                  <input
                    type={showResetNewPassword ? "text" : "password"}
                    name="resetNewPassword"
                    placeholder="Enter new password"
                    autoComplete="new-password"
                    className="w-full border border-gray-300 rounded px-3 py-2 pr-10 bg-white text-gray-900 placeholder:text-gray-400"
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-700"
                    onClick={() => setShowResetNewPassword(!showResetNewPassword)}
                    aria-label={showResetNewPassword ? "Hide password" : "Show password"}
                  >
                    {showResetNewPassword ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
                {resetError && (
                  <p className={resetErrorClassName} role="alert">{resetError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="flex-1 bg-gray-200 py-2 rounded"
                    onClick={() => {
                      setResetStep("request");
                      setResetError("");
                      setResetErrorCode("");
                    }}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="flex-1 bg-blue-600 text-white py-2 rounded disabled:opacity-50"
                    disabled={resetBusy || resetOtp.length !== 6 || !resetNewPassword}
                    onClick={confirmPasswordReset}
                  >
                    {resetBusy ? "Saving…" : "Reset password"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {cybersioMfaMode && (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-[400px] text-center">
            <h2 className="text-lg text-black font-semibold mb-2">
              {cybersioMfaMode === "enroll"
                ? "Set up CyberSIO MFA"
                : "CyberSIO MFA verification"}
            </h2>
            {cybersioMfaQr && cybersioMfaMode === "enroll" && (
              <>
                <p className="text-sm text-gray-600 mb-4">
                  Scan this QR code with Google Authenticator, Authy, or Microsoft Authenticator.
                  Scan this QR code with Google Authenticator, Authy, or Microsoft Authenticator.
                </p>
                <img
                  src={cybersioMfaQr}
                  alt="MFA QR Code"
                  className="mx-auto mb-4 w-48 h-48"
                />
              </>
            )}
            {cybersioMfaMode === "verify" && (
              <p className="text-sm text-gray-600 mb-4">
                Enter the 6-digit code from your authenticator app.
              </p>
            )}
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={cybersioMfaOtp}
              onChange={(e) => setCybersioMfaOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter 6-digit code"
              className="w-full border p-2 rounded mb-2 text-center text-black"
            />
            {cybersioMfaError && (
              <p className="text-red-500 text-sm mb-2">{cybersioMfaError}</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setCybersioMfaMode(null);
                  setCybersioMfaPurpose(null);
                  setCybersioMfaToken("");
                  setCybersioMfaOtp("");
                  setCybersioMfaQr("");
                }}
                className="flex-1 bg-gray-400 text-white py-2 rounded"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={completeCybersioMfa}
                disabled={cybersioMfaOtp.length !== 6 || isLoginLoading}
                className="flex-1 bg-blue-600 text-white py-2 rounded disabled:opacity-50"
              >
                {isLoginLoading ? "Verifying..." : "Continue"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* <Footer /> */}
    </>
  );
}
 
export default Login;
 
 