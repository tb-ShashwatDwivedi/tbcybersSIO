import {
  createContext,
  useState,
  useEffect,
  useContext,
} from "react";

import { fetchConfig } from "../../../config";

const UseLegacyRBACContext = createContext(null);

export const UseLegacyRBACProvider = ({ children }) => {
  const [useLegacyRBAC, setUseLegacyRBAC] = useState(false);
  const [useLegacyRBACLoading, setUseLegacyRBACLoading] = useState(true);

  useEffect(() => {
    const fetchConfiguration = async () => {
      setUseLegacyRBACLoading(true);
      try {
        const response = await fetchConfig();
        setUseLegacyRBAC(response?.USE_LEGACY_RBAC ?? false);
      } catch (error) {
        console.error("Failed to fetch RBAC config:", error);
        setUseLegacyRBAC(true);
      } finally {
        setUseLegacyRBACLoading(false);
      }
    };

    fetchConfiguration();
  }, []);

  return (
    <UseLegacyRBACContext.Provider
      value={{ useLegacyRBAC, setUseLegacyRBAC, useLegacyRBACLoading  }}
    >
      {children}
    </UseLegacyRBACContext.Provider>
  );
};

// Custom hook
export const useLegacyRBACContext = () => {
  const context = useContext(UseLegacyRBACContext);

  if (!context) {
    throw new Error(
      "useLegacyRBACContext must be used within UseLegacyRBACProvider"
    );
  }

  return context;
};