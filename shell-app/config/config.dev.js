// shell-app/config/config.dev.js
//
// FIX: this used to only carry KEYCLOAK_URL/REALM/CLIENT_ID. But when
// product-mf/order-mf run as Module Federation remotes inside the shell
// (the normal integrated mode, not their own standalone dev servers),
// their OWN public/index.html — and therefore their OWN config.js — is
// never loaded by the browser. Only the shell's index.html actually
// renders as the page, so only the shell's config.js ever populates
// window.__APP_CONFIG__.
//
// That meant PRODUCT_API_URL / ORDER_API_URL were always undefined here,
// and productSlice.js / orderSlice.js silently fell back to their
// hardcoded localhost defaults — which happened to be correct in dev,
// by coincidence, but would NOT have been correct in QA/prod.
//
// Fix: the shell's config.js is now the single source of truth for ALL
// three apps' runtime values, not just its own. product-mf/config/*.js
// and order-mf/config/*.js still exist and stay correct — they're used
// when running product-mf/order-mf in THEIR OWN standalone dev servers
// (npm start on port 3001/3002 directly), which is a real, separate use
// case — but they are NOT what's used in the integrated app.
window.__APP_CONFIG__ = {
  KEYCLOAK_URL: "http://localhost:8080",
  KEYCLOAK_REALM: "microapp",
  KEYCLOAK_CLIENT_ID: "microapp-frontend",
  PRODUCT_API_URL: "http://localhost:8082/api/products",
  ORDER_API_URL: "http://localhost:8083/api/orders",
};
