import Keycloak from "keycloak-js";

/**
 * Single Keycloak instance owned by the shell (host).
 * Remotes never talk to Keycloak directly — they receive the
 * access token via Redux state, injected by the shell.
 *
 * FIX: url/realm/clientId used to be hardcoded to localhost, which only
 * ever worked when running `npm start` locally. Deploying to Cloudflare
 * Pages (or anywhere else) served the exact same hardcoded localhost URL
 * to real users — Cloudflare Tunnel/Ingress makes the BACKEND reachable
 * publicly, but does nothing about a URL baked into the frontend bundle.
 *
 * These now come from window.__APP_CONFIG__ at RUNTIME, not
 * process.env at build time. Reasoning: this repo's existing
 * webpack.prod.js / webpack.prod.cf.js pattern for Module Federation
 * remote URLs (SHELL_PUBLIC_URL etc.) genuinely has to be build-time —
 * MF remote URLs are baked into how the bundle is put together. But
 * KEYCLOAK_URL is just a value the running app reads, so making it
 * build-time too would mean a separate webpack build per environment
 * for something that doesn't need one. Runtime config keeps ONE build
 * that's promoted unmodified from QA to prod — only public/config.js
 * changes at deploy time. See docs/RUNTIME_URL_FIX.md and
 * shell-app/public/config.js.
 */
const config = (typeof window !== "undefined" && window.__APP_CONFIG__) || {};

const keycloak = new Keycloak({
  url: config.KEYCLOAK_URL || "http://localhost:8080",
  realm: config.KEYCLOAK_REALM || "microapp",
  clientId: config.KEYCLOAK_CLIENT_ID || "microapp-frontend",
});

export default keycloak;
