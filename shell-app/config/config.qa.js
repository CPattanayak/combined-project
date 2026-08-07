// shell-app/config/config.qa.js
// Copied to dist/config.js by scripts/deploy-qa.sh, AFTER `npm run build`
// (or `npm run cfbuild`), right before the built files are uploaded.
//
// FIX: also carries PRODUCT_API_URL / ORDER_API_URL now — see
// config.dev.js's comment for why this file, not product-mf/order-mf's
// own config/config.qa.js, is what actually reaches the browser when
// running the integrated app.
window.__APP_CONFIG__ = {
  KEYCLOAK_URL: "https://auth-qa.myapp.com",
  KEYCLOAK_REALM: "microapp",
  KEYCLOAK_CLIENT_ID: "microapp-frontend",
  PRODUCT_API_URL: "https://api-qa.myapp.com/api/products",
  ORDER_API_URL: "https://api-qa.myapp.com/api/orders",
};
