// shell-app/config/config.prod.js
// Copied to dist/config.js by scripts/deploy-cloudflare.sh (and
// scripts/deploy-prod.sh, which calls it), AFTER the build, right before
// `wrangler pages deploy`. Matches k8s/prod/05-ingress.yaml's
// auth.myapp.com / api.myapp.com hosts, fronted by Cloudflare Tunnel.
//
// FIX: also carries PRODUCT_API_URL / ORDER_API_URL now — see
// shell-app/config/config.dev.js's comment for why this file, not
// product-mf/order-mf's own config/config.prod.js, is what actually
// reaches the browser when running the integrated app.
window.__APP_CONFIG__ = {
  KEYCLOAK_URL: "https://auth.myapp.com",
  KEYCLOAK_REALM: "microapp",
  KEYCLOAK_CLIENT_ID: "microapp-frontend",
  PRODUCT_API_URL: "https://api.myapp.com/api/products",
  ORDER_API_URL: "https://api.myapp.com/api/orders",
};
