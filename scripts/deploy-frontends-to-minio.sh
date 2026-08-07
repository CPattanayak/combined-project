#!/bin/bash
set -e

# scripts/deploy-frontends-to-minio.sh — the local equivalent of
# scripts/deploy-frontends-to-cdn.sh, targeting MinIO instead of real S3.
# You normally don't need to run this by hand — `docker compose -f
# docker-compose.cdn.yml up -d --build` already does this automatically
# via the shell-app-deploy/product-mf-deploy/order-mf-deploy services.
# This script exists for running the SAME deploy steps outside Docker
# (e.g. if MinIO is already running and you just changed frontend source
# and want to redeploy quickly without a full docker compose rebuild).

: "${PUBLIC_CDN_URL:=http://localhost:9000/frontend-cdn}"
export CDN_ENDPOINT="${CDN_ENDPOINT:-http://localhost:9000}"
export CDN_BUCKET="${CDN_BUCKET:-frontend-cdn}"
export CDN_ACCESS_KEY="${CDN_ACCESS_KEY:-minioadmin}"
export CDN_SECRET_KEY="${CDN_SECRET_KEY:-minioadmin123}"
export APP_VERSION="${APP_VERSION:-local}"
export PUBLIC_CDN_URL

export SHELL_PUBLIC_URL="${PUBLIC_CDN_URL}/shell-app/${APP_VERSION}/"
export PRODUCT_MF_URL="${PUBLIC_CDN_URL}/product-mf/${APP_VERSION}/remoteEntry.js"
export ORDER_MF_URL="${PUBLIC_CDN_URL}/order-mf/${APP_VERSION}/remoteEntry.js"
export PRODUCT_MF_PUBLIC_URL="${PUBLIC_CDN_URL}/product-mf/${APP_VERSION}/"
export ORDER_MF_PUBLIC_URL="${PUBLIC_CDN_URL}/order-mf/${APP_VERSION}/"
export SHELL_URL="${PUBLIC_CDN_URL}/shell-app/${APP_VERSION}/remoteEntry.js"

# FIX (see docs/RUNTIME_URL_FIX.md): APP_ENV tells upload-to-cdn.js
# (run via `npm run deploy` below) which config/config.<APP_ENV>.js to
# stamp onto dist/config.js right before uploading — this is how
# KEYCLOAK_URL / PRODUCT_API_URL / ORDER_API_URL get set, at UPLOAD time,
# not as build-time env vars (unlike SHELL_PUBLIC_URL etc. above, which
# genuinely are build-time since they affect Module Federation wiring).
export APP_ENV="${APP_ENV:-dev}"

for app in shell-app product-mf order-mf; do
  echo "=== Building and deploying $app ==="
  cd "$app"
  npm install
  npm run build
  npm run deploy
  cd ..
done

echo ""
echo "Deployed to local MinIO."
echo "Open: ${PUBLIC_CDN_URL}/shell-app/${APP_VERSION}/index.html"
echo "(Backend services + Keycloak must already be running — see"
echo " docker-compose.cdn.yml or run docker compose -f docker-compose.cdn.yml up -d)"
