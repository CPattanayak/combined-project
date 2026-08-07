// NOTE: STANDALONE MODE ONLY. When this app runs as a Module Federation
// remote inside shell-app (the normal integrated mode), this file is
// NEVER loaded — only shell-app's own config.js is. This file only
// applies when running this app's own dev server directly
// (npm start on its own port). shell-app/config/config.prod.js is the
// single source of truth for the integrated app — keep both in sync.
//
// product-mf/config/config.prod.js
// Copied to dist/config.js by scripts/deploy-cloudflare.sh, right before
// `wrangler pages deploy`. Matches k8s/prod/05-ingress.yaml's
// api.myapp.com host, fronted by Cloudflare Tunnel.
window.__APP_CONFIG__ = {
  PRODUCT_API_URL: "https://api.myapp.com/api/products",
};
