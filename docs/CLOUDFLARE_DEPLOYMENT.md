# Deploying Frontends to Cloudflare Pages

> 💡 **For production specifically**, `docs/PROD_CLOUDFLARE_SETUP.md` is
> the complete step-by-step checklist combining THIS doc's Pages setup
> with the Cloudflare Tunnel backend setup in one place, in the right
> order. Read this doc for the underlying mechanism/reasoning; use that
> one as your actual runbook.

An alternative to S3+CloudFront (`docs/PRODUCTION_CDN.md`) — free tier
with unlimited bandwidth, good fit for this project's 3 frontend apps.
Backend services (`user-service`/`product-service`/`order-service`) are
UNCHANGED by this — they still deploy via containers/Kubernetes as
described in `k8s/README.md`. This doc covers the frontend half only.

## 1. Install and authenticate Wrangler

```bash
npm install -g wrangler
wrangler login
```
Opens a browser to authenticate against your Cloudflare account.

## 2. Add `_headers` for CORS (already done in this project)

Each app has `public/_headers`:
```
/*
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: GET, HEAD, OPTIONS
```
This is required because Module Federation fetches `remoteEntry.js` and
chunk files across origins (e.g. `shell-app.pages.dev` fetching from
`product-mf.pages.dev`) — without this header, browsers block the request.

`HtmlWebpackPlugin` only copies `index.html` into `dist/` during build —
it does NOT copy other files from `public/`. Each app's `npm run build`
now automatically runs `scripts/copy-headers.js` afterward (via npm's
`postbuild` convention) to copy `_headers` into `dist/` too, so Cloudflare
picks it up. You don't need to do anything extra for this — it's already wired.

Once you know your real domain names, tighten `Access-Control-Allow-Origin: *`
to your actual shell URL instead of allowing any origin.

## 3. Deploy all three apps

```bash
bash scripts/deploy-cloudflare.sh
```

This script no longer takes URL arguments. Module Federation remote URLs
(`shell-app-kws.pages.dev` etc.) live in each app's `webpack.prod.cf.js`,
built via `npm run cfbuild`. `KEYCLOAK_URL` / `PRODUCT_API_URL` /
`ORDER_API_URL` live in each app's `config/config.prod.js`, stamped onto
`dist/config.js` right before `wrangler pages deploy` runs — this is a
runtime value, not baked into the bundle, so double check those files
have the right domains for your setup before running this.

> ⚠️ If login or API calls hit `http://localhost:...` in a deployed
> build, check `config/config.prod.js` in the relevant app, not this
> script or its env vars. See `docs/RUNTIME_URL_FIX.md` for the full
> story and why Cloudflare Tunnel alone doesn't handle this.

First run creates 3 Cloudflare Pages projects (`shell-app`, `product-mf`,
`order-mf`) and deploys each. Subsequent runs redeploy the same projects —
Cloudflare Pages keeps a full deployment history per project, so every
deploy is independently rollback-able from the Cloudflare dashboard.

If you'd rather use your own domain names instead of `*.pages.dev`, add a
Custom Domain to each Pages project in the Cloudflare dashboard (Pages →
your project → Custom domains), then update the hardcoded URLs in each
app's `webpack.prod.cf.js` to match.

## 4. Update Keycloak's allowed origins

Edit `keycloak/realm-export.json` — add your real Pages URL alongside the
existing `localhost` entries (don't remove those; you likely still want
local dev to work):

```json
"redirectUris": [
  "http://localhost:3000/*",
  "http://localhost:9000/*",
  "https://shell-app.pages.dev/*"
],
"webOrigins": [
  "http://localhost:3000",
  "http://localhost:9000",
  "https://shell-app.pages.dev"
]
```

If Keycloak is already running against the old realm config, re-import
(see `docker/README.md`'s Keycloak admin console instructions) or update
this client directly in the Admin Console: Clients → `microapp-frontend` →
Access settings → add the URLs there instead of re-importing.

## 5. Update backend CORS

Wherever your backends actually run in production (Kubernetes —
`k8s/04-backend-services.yaml`, or Docker Compose — whichever compose file
applies), set:
```
CORS_ALLOWED_ORIGINS=https://shell-app.pages.dev
```
Add `product-mf.pages.dev`/`order-mf.pages.dev` too only if those apps
ever call the backend directly (uncommon — usually only the shell's
origin matters, since that's what the browser's address bar shows and
what CORS actually checks against, regardless of which micro-frontend's
code made the fetch).

## 6. Verify

Open `https://shell-app.pages.dev` — should redirect to Keycloak login,
same as the MinIO-local and container setups. Check DevTools → Network
tab for `remoteEntry.js` requests to `product-mf.pages.dev` and
`order-mf.pages.dev` returning `200` with CORS headers present.

## Automatic deploys on every git push (recommended over manual runs)

In the Cloudflare dashboard: **Pages → Create a project → Connect to Git**,
select each app's folder as the project root, set build command
`npm run build`, output directory `dist`, and add the same env vars from
step 3 (`SHELL_PUBLIC_URL`, `PRODUCT_MF_URL`, etc. — see each app's
`webpack.prod.js` for the exact variable names it reads) under that
project's Settings → Environment variables. Every push to the connected
branch then auto-builds and auto-deploys — no manual `wrangler` commands needed.
