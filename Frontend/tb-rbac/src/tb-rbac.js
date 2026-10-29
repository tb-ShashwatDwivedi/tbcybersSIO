import "regenerator-runtime/runtime";
import React from "react";
import ReactDOMClient from "react-dom/client";
import singleSpaReact from "single-spa-react";
import App from './App.jsx'

const lifecycles = singleSpaReact({
  React,
  ReactDOMClient,
  rootComponent: App,
  errorBoundary(err, info, props) {
    // Customize the root error boundary for your microfrontend here.
    return null;
  },
});

export const { bootstrap, mount, unmount } = lifecycles;

export { default as ProductPermissionsAdmin } from "./pages/product-admin/ProductPermissionsAdmin.jsx";
export { default as ProductProfilesAdmin } from "./pages/product-admin/ProductProfilesAdmin.jsx";
