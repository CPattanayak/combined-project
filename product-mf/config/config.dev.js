// NOTE: STANDALONE MODE ONLY. When this app runs as a Module Federation
// remote inside shell-app (the normal integrated mode), this file is
// NEVER loaded — only shell-app's own config.js is. This file only
// applies when running this app's own dev server directly
// (npm start on its own port). shell-app/config/config.dev.js is the
// single source of truth for the integrated app — keep both in sync.
//
// product-mf/config/config.dev.js
window.__APP_CONFIG__ = {
  PRODUCT_API_URL: "http://localhost:8082/api/products",
};
