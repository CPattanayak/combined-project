#!/bin/bash
set -e

# scripts/deploy-cloudflare.sh
#
# Builds and deploys all three frontends to Cloudflare Pages via
# Wrangler. Unlike deploy-frontends-to-cdn.sh (S3+CloudFront, uses the
# AWS SDK upload script), this uses Wrangler's own "pages deploy" command
# instead — Cloudflare Pages isn't a raw S3-style bucket, so
# scripts/upload-to-cdn.js (the AWS SDK script) doesn't apply here.
#
# Prerequisites:
#   npm install -g wrangler
#   wrangler login
#
# Usage:
#   SHELL_PAGES_URL=https://shell-app.pages.dev \
#   PRODUCT_MF_PAGES_URL=https://product-mf.pages.dev \
#   ORDER_MF_PAGES_URL=https://order-mf.pages.dev \
#   bash scripts/deploy-cloudflare.sh
#
# First run creates each Pages project (named shell-app/product-mf/order-mf
# below — rename via the --project-name flags if you want different names).
# Subsequent runs redeploy the same projects.

: "${SHELL_PAGES_URL:?Set SHELL_PAGES_URL, e.g. https://shell-app.pages.dev}"
: "${PRODUCT_MF_PAGES_URL:?Set PRODUCT_MF_PAGES_URL, e.g. https://product-mf.pages.dev}"
: "${ORDER_MF_PAGES_URL:?Set ORDER_MF_PAGES_URL, e.g. https://order-mf.pages.dev}"

echo "=== Building and deploying shell-app ==="
cd shell-app
SHELL_PUBLIC_URL="${SHELL_PAGES_URL}/" \
PRODUCT_MF_URL="${PRODUCT_MF_PAGES_URL}/remoteEntry.js" \
ORDER_MF_URL="${ORDER_MF_PAGES_URL}/remoteEntry.js" \
npm install && npm run build
wrangler pages deploy dist --project-name=shell-app
cd ..

echo "=== Building and deploying product-mf ==="
cd product-mf
PRODUCT_MF_PUBLIC_URL="${PRODUCT_MF_PAGES_URL}/" \
SHELL_URL="${SHELL_PAGES_URL}/remoteEntry.js" \
npm install && npm run build
wrangler pages deploy dist --project-name=product-mf
cd ..

echo "=== Building and deploying order-mf ==="
cd order-mf
ORDER_MF_PUBLIC_URL="${ORDER_MF_PAGES_URL}/" \
SHELL_URL="${SHELL_PAGES_URL}/remoteEntry.js" \
npm install && npm run cfbuild
wrangler pages deploy dist --project-name=order-mf
cd ..

echo ""
echo "Deployed. Open: ${SHELL_PAGES_URL}"
echo ""
echo "REMINDER — two things still need updating manually before login/API"
echo "calls will work (see docs/CLOUDFLARE_DEPLOYMENT.md):"
echo "  1. keycloak/realm-export.json -> add ${SHELL_PAGES_URL}/* to"
echo "     redirectUris and ${SHELL_PAGES_URL} to webOrigins"
echo "  2. Each backend's CORS_ALLOWED_ORIGINS -> add ${SHELL_PAGES_URL}"
echo "     (and PRODUCT_MF_PAGES_URL/ORDER_MF_PAGES_URL if they ever call"
echo "     the backend directly)"
