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
#   bash scripts/deploy-cloudflare.sh
#
# FIX: this script used to run `npm run build` (webpack.prod.js — reads
# Module Federation remote URLs from env vars, defaulting to placeholder
# https://myapp.com/... values) for shell-app and product-mf, but
# `npm run cfbuild` (webpack.prod.cf.js — has the REAL, already-live
# pages.dev URLs hardcoded: shell-app-kws, product-mf-1ly, order-mf) for
# order-mf only. All three now consistently use cfbuild, so Module
# Federation remotes resolve correctly regardless of what env vars this
# script's caller happens to set.
#
# Because of that, this script no longer takes SHELL_PAGES_URL /
# PRODUCT_MF_PAGES_URL / ORDER_MF_PAGES_URL args — the real URLs live in
# each app's webpack.prod.cf.js, not here. If you rename a Pages project
# or get a new pages.dev URL, update the relevant webpack.prod.cf.js file
# directly (search for its PUBLIC_URL / SHELL_URL constants).
#
# KEYCLOAK_URL / PRODUCT_API_URL / ORDER_API_URL are NOT build-time here
# either — see docs/RUNTIME_URL_FIX.md. This script builds ONCE per app
# (same output regardless of environment) and then stamps the correct
# config/config.prod.js onto dist/config.js right before upload. If you
# need different API/Keycloak URLs, edit config/config.prod.js in each
# app rather than passing env vars to this script.

SHELL_URL="https://shell-app-kws.pages.dev"

echo "=== Building and deploying shell-app ==="
cd shell-app
npm install && npm run cfbuild
cp config/config.prod.js dist/config.js
wrangler pages deploy dist --project-name=shell-app
cd ..

echo "=== Building and deploying product-mf ==="
cd product-mf
npm install && npm run cfbuild
cp config/config.prod.js dist/config.js
wrangler pages deploy dist --project-name=product-mf
cd ..

echo "=== Building and deploying order-mf ==="
cd order-mf
npm install && npm run cfbuild
cp config/config.prod.js dist/config.js
wrangler pages deploy dist --project-name=order-mf
cd ..

echo ""
echo "Deployed. Open: ${SHELL_URL}"
echo ""
echo "REMINDER — things that still need updating manually before login/API"
echo "calls will work (see docs/CLOUDFLARE_DEPLOYMENT.md and"
echo "docs/RUNTIME_URL_FIX.md):"
echo "  1. keycloak/realm-export.json -> add ${SHELL_URL}/* to"
echo "     redirectUris and ${SHELL_URL} to webOrigins"
echo "  2. Each backend's CORS_ALLOWED_ORIGINS -> must match ${SHELL_URL}"
echo "     EXACTLY (see k8s/prod/04-backend-services.yaml — this has"
echo "     drifted from the real deployed URL before, double check it)"
echo "  3. If any of the 3 apps' config/config.prod.js values changed,"
echo "     confirm they're correct before this script runs — it"
echo "     overwrites dist/config.js fresh on every run from that file."
