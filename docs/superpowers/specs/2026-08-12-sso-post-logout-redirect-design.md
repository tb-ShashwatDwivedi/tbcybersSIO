# SSO Post Logout Redirect URI

## Goal
Provide a fixed `post_logout_redirect_uri` that matches Keycloak **Valid post logout redirect URIs**.

## Decision
Add `SSO_POST_LOGOUT_REDIRECT_URI` in `microfrontends.json` (same pattern as `IAM_POST_LOGIN_REDIRECT` / `SSO_OAUTH_REDIRECT_URI`).

## Value
`https://192.168.0.32:9000/login`

## Changes
1. `Frontend/root-config/public/microfrontends.json` — add key
2. `Frontend/shared-lib/src/config.js` — copy key into runtime config
3. `Frontend/shared-lib/src/components/Common/contexts/UserContext.jsx` — use config in `signOut`, fallback `${origin}/login`

## Keycloak
Register the same URL under the client’s Valid post logout redirect URIs.

## Out of scope
Backend env fallback cleanup (`IAM_POST_LOGIN_REDIRECT` used when logout URI missing).
