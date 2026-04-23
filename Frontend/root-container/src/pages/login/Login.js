import React, { useEffect, useState } from "react";
import { ReloadIcon, LockClosedIcon, PersonIcon } from "@radix-ui/react-icons";
import {
  generateCaptcha,
  tb_logo,
  FormInput,
  useSharedUser,
  SSOLoginButton,
  Footer,

} from "@tb/cybersio-platform-shared";
import loginBg from "../../../public/login_bg2.png";


function Login(props) {
  const { login, loginROPC } = useSharedUser();
  const [captchaValue, setCaptchaValue] = useState(generateCaptcha());
  const [inputCaptcha, setInputCaptcha] = useState("");
  var [isLoading, setIsLoading] = useState(false);
  var [loginError, setError] = useState(null);
  var [loginValue, setLoginValue] = useState("");
  var [passwordValue, setPasswordValue] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (loginError) {
      setCaptchaValue(generateCaptcha());
    }
  }, [loginError]);

  // Handle input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === "username") {
      setLoginValue(value);
    } else if (name === "password") {
      setPasswordValue(value);
    } else if (name === "captchaInput") {
      setInputCaptcha(value);
    }
  };

  // Refresh captcha
  const refreshCaptcha = () => {
    setCaptchaValue(generateCaptcha());
    setInputCaptcha("");
  };

  // Handle login submission (traditional)
  const handleLogin = async () => {
    try {
      await login(
        loginValue,
        passwordValue,
        props.history,
        setIsLoading,
        setError,
        captchaValue.answer,
        inputCaptcha
      );
    } catch (error) {
      console.error("Login error:", error);
      setError("Login failed. Please try again.");
      setIsLoading(false);
    }
  };

  // Handle ROPC submission via SSO button
  const handleRopcLogin = async () => {
    try {
      await loginROPC(
        loginValue,
        passwordValue,
        props.history,
        setIsLoading,
        setError
      );
    } catch (error) {
      console.error("ROPC login error:", error);
      setError("SSO login failed. Please try again.");
      setIsLoading(false);
    }
  };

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
        <div className="absolute inset-0 bg-opacity-10"></div>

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
              <form className="space-y-4" onSubmit={(e) => {
                e.preventDefault();
                handleLogin();
              }}>
                {/* Username Field */}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-200 dark:text-gray-300">
                    Username
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <FormInput
                    name="username"
                    type="text"
                    placeholder="Enter your username"
                    value={loginValue}
                    onChange={handleInputChange}
                    required
                    icon={PersonIcon}
                    size="sm"
                    autoComplete="username"
                  />
                </div>

                {/* Password Field */}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-200 dark:text-gray-300">
                    Password
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <FormInput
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
                  />
                </div>

                {/* Captcha Field */}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-200">
                    Security Verification
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex-1 bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 font-mono text-base font-bold text-gray-200 text-center">
                      {captchaValue.question} = ?
                    </div>
                    <button
                      type="button"
                      onClick={refreshCaptcha}
                      className="p-2 text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded-lg transition-colors"
                      title="Refresh captcha"
                    >
                      <ReloadIcon className="w-5 h-5" />
                    </button>
                  </div>
                  <FormInput
                    name="captchaInput"
                    type="text"
                    placeholder="Enter the answer"
                    value={inputCaptcha}
                    onChange={handleInputChange}
                    required
                    size="sm"
                  />
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={
                    isLoading ||
                    loginValue.length === 0 ||
                    passwordValue.length === 0 ||
                    inputCaptcha.length === 0
                  }

                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2 px-3 rounded-lg transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed min-h-[40px] text-sm"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                      Signing in...
                    </div>
                  ) : (
                    "Sign In"
                  )}
                </button>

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

                {/* SSO Login Button triggers ROPC */}
                <SSOLoginButton onClick={handleRopcLogin} />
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

    </>
  );
}

export default Login;
