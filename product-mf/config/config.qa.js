// NOTE: STANDALONE MODE ONLY. When this app runs as a Module Federation
// remote inside shell-app (the normal integrated mode), this file is
// NEVER loaded — only shell-app's own config.js is. This file only
// applies when running this app's own dev server directly
// (npm start on its own port). shell-app/config/config.qa.js is the
// single source of truth for the integrated app — keep both in sync.
//
// product-mf/config/config.qa.js
// Copied to dist/config.js by scripts/deploy-qa.sh, right before upload.
window.__APP_CONFIG__ = {
  PRODUCT_API_URL: "https://api-qa.myapp.com/api/products",
};
