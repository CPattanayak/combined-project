#!/bin/bash
set -e

# scripts/deploy-qa.sh
#
# Deploys the FULL QA environment to a Kubernetes cluster:
#   - Postgres, Keycloak, all 3 backend services       -> k8s/qa/*.yaml
#   - MinIO (self-hosted, in-cluster CDN)                -> k8s/qa/08-minio.yaml
#   - All 3 frontends, built + uploaded to that MinIO   -> k8s/qa/09-frontend-deploy-jobs.yaml
#
# This assumes kubectl is already configured against your QA cluster
# (check with `kubectl config current-context` before running this).
#
# Usage:
#   REGISTRY=myregistry.io bash scripts/deploy-qa.sh

: "${REGISTRY:?Set REGISTRY, e.g. myregistry.io}"
CDN_QA_URL="${CDN_QA_URL:-https://cdn-qa.myapp.com}"
APP_VERSION="${APP_VERSION:-v1}"

# NOTE: KEYCLOAK_URL / PRODUCT_API_URL / ORDER_API_URL are NOT build args
# here — see docs/RUNTIME_URL_FIX.md. They're runtime values read from
# window.__APP_CONFIG__, stamped onto dist/config.js by
# scripts/upload-to-cdn.js (via the APP_ENV env var) right before upload
# to MinIO — see k8s/qa/09-frontend-deploy-jobs.yaml, which sets
# APP_ENV: qa on each Job. This script only builds the images; it doesn't
# run them, so it has nothing to do with that env var directly.

echo "=== 1. Building and pushing backend images (tag: qa) ==="
docker build -t "${REGISTRY}/user-service:qa" -f user-service/Dockerfile .
docker build -t "${REGISTRY}/product-service:qa" -f product-service/Dockerfile .
docker build -t "${REGISTRY}/order-service:qa" -f order-service/Dockerfile .
docker push "${REGISTRY}/user-service:qa"
docker push "${REGISTRY}/product-service:qa"
docker push "${REGISTRY}/order-service:qa"

echo "=== 2. Building and pushing frontend CDN images (tag: qa) ==="
docker build \
  --build-arg SHELL_PUBLIC_URL="${CDN_QA_URL}/frontend-cdn/shell-app/${APP_VERSION}/" \
  --build-arg PRODUCT_MF_URL="${CDN_QA_URL}/frontend-cdn/product-mf/${APP_VERSION}/remoteEntry.js" \
  --build-arg ORDER_MF_URL="${CDN_QA_URL}/frontend-cdn/order-mf/${APP_VERSION}/remoteEntry.js" \
  -t "${REGISTRY}/shell-app-cdn:qa" -f shell-app/Dockerfile.cdn ./shell-app
docker push "${REGISTRY}/shell-app-cdn:qa"

docker build \
  --build-arg PRODUCT_MF_PUBLIC_URL="${CDN_QA_URL}/frontend-cdn/product-mf/${APP_VERSION}/" \
  --build-arg SHELL_URL="${CDN_QA_URL}/frontend-cdn/shell-app/${APP_VERSION}/remoteEntry.js" \
  -t "${REGISTRY}/product-mf-cdn:qa" -f product-mf/Dockerfile.cdn ./product-mf
docker push "${REGISTRY}/product-mf-cdn:qa"

docker build \
  --build-arg ORDER_MF_PUBLIC_URL="${CDN_QA_URL}/frontend-cdn/order-mf/${APP_VERSION}/" \
  --build-arg SHELL_URL="${CDN_QA_URL}/frontend-cdn/shell-app/${APP_VERSION}/remoteEntry.js" \
  -t "${REGISTRY}/order-mf-cdn:qa" -f order-mf/Dockerfile.cdn ./order-mf
docker push "${REGISTRY}/order-mf-cdn:qa"

echo "=== 3. Applying QA Kubernetes manifests ==="
echo "!!! Before this runs for the first time, edit k8s/qa/01-secrets.yaml"
echo "!!! and k8s/qa/08-minio.yaml's Secret with real passwords."
kubectl apply -f k8s/qa/00-namespace.yaml
kubectl apply -f k8s/qa/01-secrets.yaml
kubectl apply -f k8s/qa/02-postgres.yaml
kubectl apply -f k8s/qa/03-keycloak.yaml
kubectl apply -f k8s/qa/04-backend-services.yaml
kubectl apply -f k8s/qa/08-minio.yaml

echo "=== 4. Waiting for MinIO to be ready before running upload Jobs ==="
kubectl wait --for=condition=ready pod -l app=minio -n microapp-qa --timeout=120s
kubectl wait --for=condition=complete job/minio-bucket-setup -n microapp-qa --timeout=60s

echo "=== 5. Running frontend build-and-upload Jobs ==="
# Delete any previous run of these Jobs first — Jobs don't re-run in
# place, they must be deleted and re-applied to run again.
kubectl delete job shell-app-deploy product-mf-deploy order-mf-deploy -n microapp-qa --ignore-not-found
kubectl apply -f k8s/qa/09-frontend-deploy-jobs.yaml
kubectl wait --for=condition=complete job/shell-app-deploy -n microapp-qa --timeout=120s
kubectl wait --for=condition=complete job/product-mf-deploy -n microapp-qa --timeout=120s
kubectl wait --for=condition=complete job/order-mf-deploy -n microapp-qa --timeout=120s

echo "=== 6. Applying Ingress ==="
kubectl apply -f k8s/qa/05-ingress.yaml

echo ""
echo "QA deployment complete."
echo "Open: ${CDN_QA_URL}/frontend-cdn/shell-app/${APP_VERSION}/index.html"
echo ""
echo "REMINDER — still needed before login/API calls fully work:"
echo "  1. Point DNS for api-qa.myapp.com, auth-qa.myapp.com, cdn-qa.myapp.com"
echo "     at your QA cluster's Ingress controller (or Cloudflare Tunnel)."
echo "  2. Update keycloak/realm-export.json's redirectUris/webOrigins to"
echo "     include ${CDN_QA_URL} (see docs/K8S_MINIO_CDN.md step 5)."
