#!/bin/bash
set -e

# scripts/deploy-frontends-to-cdn.sh
#
# Deploys ONLY the 3 frontend apps to real AWS S3 + CloudFront.
# Backend services (user-service/product-service/order-service) are
# NOT touched by this script — they deploy separately via the existing
# container/Kubernetes path (see k8s/README.md), since they need a real
# running server (database connections, JWT validation) that a CDN can't
# provide. This split — CDN for frontends, containers/K8s for backends —
# is the combined architecture this project demonstrates.
#
# Usage:
#   CDN_BUCKET=my-bucket \
#   CDN_ACCESS_KEY=AKIA... \
#   CDN_SECRET_KEY=... \
#   CLOUDFRONT_URL=https://cdn.myapp.com \
#   API_DOMAIN=https://api.myapp.com \
#   APP_VERSION=v1.0.0 \
#   bash scripts/deploy-frontends-to-cdn.sh

: "${CDN_BUCKET:?Set CDN_BUCKET to your real S3 bucket name}"
: "${CDN_ACCESS_KEY:?Set CDN_ACCESS_KEY (AWS access key id)}"
: "${CDN_SECRET_KEY:?Set CDN_SECRET_KEY (AWS secret access key)}"
: "${CLOUDFRONT_URL:?Set CLOUDFRONT_URL, e.g. https://cdn.myapp.com}"

export PUBLIC_CDN_URL="$CLOUDFRONT_URL"
unset CDN_ENDPOINT   # omit -> AWS SDK talks to real S3, not MinIO
export CDN_REGION="${CDN_REGION:-us-east-1}"
export APP_VERSION="${APP_VERSION:-latest}"

# These become the webpack build-time env vars each app's webpack.prod.js
# already reads — see shell-app/webpack.prod.js, product-mf/webpack.prod.js,
# order-mf/webpack.prod.js. No code changes needed for this to work; only
# these values change between MinIO-local and real-CDN-prod.
export SHELL_PUBLIC_URL="${CLOUDFRONT_URL}/shell-app/${APP_VERSION}/"
export PRODUCT_MF_URL="${CLOUDFRONT_URL}/product-mf/${APP_VERSION}/remoteEntry.js"
export ORDER_MF_URL="${CLOUDFRONT_URL}/order-mf/${APP_VERSION}/remoteEntry.js"
export PRODUCT_MF_PUBLIC_URL="${CLOUDFRONT_URL}/product-mf/${APP_VERSION}/"
export ORDER_MF_PUBLIC_URL="${CLOUDFRONT_URL}/order-mf/${APP_VERSION}/"
export SHELL_URL="${CLOUDFRONT_URL}/shell-app/${APP_VERSION}/remoteEntry.js"

for app in shell-app product-mf order-mf; do
  echo "=== Building and deploying $app (version: $APP_VERSION) ==="
  cd "$app"
  npm install
  npm run build
  npm run deploy
  cd ..
done

echo ""
echo "Frontends deployed to S3 + CloudFront."
echo "Open: ${CLOUDFRONT_URL}/shell-app/${APP_VERSION}/index.html"
echo ""
echo "Reminder: the backend services (user-service/product-service/"
echo "order-service) and Keycloak still need to be running and reachable"
echo "at whatever \$API_DOMAIN / Keycloak URL your production Kubernetes"
echo "cluster exposes them at — see k8s/README.md. This script only"
echo "handles the frontend/CDN half of the deployment."
