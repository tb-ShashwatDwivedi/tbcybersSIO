import React from "react";
import {
  AppConfigProvider,
  SharedUserProvider,
  SharedThemeProvider,
  UseLegacyRBACProvider,
} from "@tb/cybersio-platform-shared";
import App from "./App";
import "./index.css";

export default function Root(props) {
  return (
    <AppConfigProvider>
      <SharedUserProvider>
        <UseLegacyRBACProvider>
          <SharedThemeProvider>
            <App />
          </SharedThemeProvider>
        </UseLegacyRBACProvider>
      </SharedUserProvider>
    </AppConfigProvider>
  );
}
