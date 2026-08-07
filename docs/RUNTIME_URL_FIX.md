# Fix: Hardcoded `localhost` URLs in Keycloak & API Calls

> Read this if login or API calls silently target `localhost` in a
> deployed build, or if you're wondering why `KEYCLOAK_URL` /
> `PRODUCT_API_URL` / `ORDER_API_URL` aren't handled the same way as
> `SHELL_PUBLIC_URL` / `PRODUCT_MF_URL` etc.

## The bug

Three files had URLs hardcoded to `localhost`, with no way to override
them per environment:

| File | Hardcoded value |
|---|---|
| `shell-app/src/auth/keycloak.js` | `url: "http://localhost:8080"` |
| `product-mf/src/store/productSlice.js` | `API_BASE = "http://localhost:8082/api/products"` |
| `order-mf/src/store/orderSlice.js` | `API_BASE = "http://localhost:8083/api/orders"` |

This worked in local dev (`npm start`) because Keycloak and the backend
services really do run on `localhost` there. It broke everywhere else —
Cloudflare Pages, MinIO/QA, production — because `http://localhost:8080`
is resolved by the **visitor's own browser**, not by any server. Cloudflare
Tunnel / the Kubernetes Ingress make the *backend* reachable at
`auth.myapp.com` / `api.myapp.com`; nothing told the *frontend bundle* to
look there instead of `localhost`.

## Why this is a RUNTIME fix, not a build-time one (important distinction)

This repo already has a correct, working build-time pattern for Module
Federation remote URLs — `SHELL_PUBLIC_URL`, `PRODUCT_MF_URL`, etc. are
read via `process.env.X` in each `webpack.prod.js`, injected via Docker
`ARG`/`ENV`. **That pattern is correct for those specific values** because
MF remote URLs are baked into how the bundle is put together — there's no
way around a build-time value there.

`KEYCLOAK_URL` / `PRODUCT_API_URL` / `ORDER_API_URL` are different: the
running app just *reads* these, they don't affect how the bundle is
constructed. Making them build-time too (which an earlier version of this
fix did, via `webpack.DefinePlugin`) would mean:

- A separate build per environment for something that doesn't need one
- Can't promote the exact same tested build from QA → prod (rebuilding
  for prod means it's not literally the same bytes that passed QA)
- Every deploy script needs to pass matching env vars at build time, or
  the value silently falls back to a wrong default

So these three values are **runtime** config instead — read from
`window.__APP_CONFIG__`, set by a small `config.js` file loaded via
`<script src="/config.js">` **before** the app bundle, and swapped
**after** the build, right before upload/deploy. One build, multiple
possible `config.js` files sitting next to it.

```js
// shell-app/src/auth/keycloak.js
const config = (typeof window !== "undefined" && window.__APP_CONFIG__) || {};

const keycloak = new Keycloak({
  url: config.KEYCLOAK_URL || "http://localhost:8080",
  realm: config.KEYCLOAK_REALM || "microapp",
  clientId: config.KEYCLOAK_CLIENT_ID || "microapp-frontend",
});
```

```js
// product-mf/src/store/productSlice.js
const API_BASE =
  (typeof window !== "undefined" && window.__APP_CONFIG__?.PRODUCT_API_URL) ||
  "http://localhost:8082/api/products";

// order-mf/src/store/orderSlice.js — same pattern, ORDER_API_URL
```

## The pieces, per app (`shell-app`, `product-mf`, `order-mf` all follow this)

```
<app>/
├── public/
│   ├── index.html        <script src="/config.js"> added, BEFORE the bundle script
│   └── config.js          placeholder — points at localhost, checked into git
├── config/
│   ├── config.dev.js       same as the public/config.js placeholder
│   ├── config.qa.js        points at api-qa.myapp.com / auth-qa.myapp.com
│   └── config.prod.js      points at api.myapp.com / auth.myapp.com
└── scripts/
    ├── copy-headers.js      now also copies public/config.js -> dist/config.js on every build
    └── upload-to-cdn.js     stamps config/config.<APP_ENV>.js onto dist/config.js right before upload
```

`config.js` is **never cached** (`Cache-Control: no-store` / `no-cache`)
in both `public/_headers` (Cloudflare Pages) and `upload-to-cdn.js`
(MinIO/S3) — caching it risks serving a stale/wrong environment's URLs
after a redeploy, the same reason `remoteEntry.js` is never cached either.

## Where `APP_ENV` / the environment's `config.js` gets selected, per deployment path

| Path | How `config.js` gets the right values |
|---|---|
| `npm start` (local dev) | `public/config.js` placeholder ships with localhost values already — nothing to swap |
| `scripts/deploy-cloudflare.sh` | `cp config/config.prod.js dist/config.js`, right before each `wrangler pages deploy` |
| `scripts/deploy-qa.sh` → `k8s/qa/09-frontend-deploy-jobs.yaml` | Job sets `APP_ENV: qa` as a container env var; `upload-to-cdn.js` (run via `npm run deploy`, the image's `CMD`) reads it and copies `config/config.qa.js` onto `dist/config.js` before uploading to MinIO |
| `docker-compose.cdn.yml` (local MinIO) | Each `*-deploy` service sets `APP_ENV: dev` |
| `scripts/deploy-frontends-to-minio.sh` | `export APP_ENV=dev` (or override), before `npm run deploy` |
| `scripts/deploy-frontends-to-cdn.sh` (real S3+CloudFront) | `export APP_ENV=prod` (default), before `npm run deploy` |

Note the split: **build-time** env vars (`SHELL_PUBLIC_URL` etc.) are
passed to `npm run build` / `docker build --build-arg`. **Runtime**
`APP_ENV` is passed to `npm run deploy` / the already-built container at
run time — these are two different steps, don't conflate them.

## Second bug found while fixing this: `npm run build` vs `npm run cfbuild`

`scripts/deploy-cloudflare.sh` used to run `npm run build`
(`webpack.prod.js` — reads MF remote URLs from env vars, defaulting to
placeholder `https://myapp.com/...` values) for `shell-app` and
`product-mf`, but `npm run cfbuild` (`webpack.prod.cf.js` — has the REAL
already-live `pages.dev` URLs hardcoded: `shell-app-kws`, `product-mf-1ly`,
`order-mf`) for `order-mf` only. Only `order-mf` was actually using the
config that matches what's deployed.

Fixed: all three apps now consistently use `npm run cfbuild` in
`scripts/deploy-cloudflare.sh`, so Module Federation remotes resolve
correctly regardless of what (now-removed) `*_PAGES_URL` env vars a
caller might have set.

## Third bug found while fixing this: CORS origin mismatch

`k8s/prod/04-backend-services.yaml` set:

```yaml
CORS_ALLOWED_ORIGINS: "https://shell-app.pages.dev"
```

The real deployed shell app (per `shell-app/webpack.prod.cf.js`) is at
`https://shell-app-kws.pages.dev` — different hostname, so real production
API requests would've been CORS-blocked even after the URL fixes above.
Corrected for all three backend services in that file.

**Double-check this value matches your actual Cloudflare Pages URL before
deploying** — it's a plain string, not derived from anything.

## Fourth bug found while fixing this: only the shell's `config.js` ever loads

`product-mf` and `order-mf` are Module Federation *remotes* — their own
`public/index.html` (and therefore their own `config/config.*.js`) is
only ever used when running their standalone dev server directly
(`npm start` on port 3001/3002). When they run as remotes inside the
shell (the normal integrated mode), only the **shell's** `index.html`
is actually rendered by the browser, so only the **shell's** `config.js`
ever populates `window.__APP_CONFIG__`.

That meant `PRODUCT_API_URL` / `ORDER_API_URL` were always `undefined`
in the integrated app — `productSlice.js` / `orderSlice.js` silently
fell back to their hardcoded `localhost` defaults every time, correct by
coincidence in dev, wrong in QA/prod.

**Fix:** `shell-app/config/config.{dev,qa,prod}.js` is now the single
source of truth for **all three apps'** runtime values, not just the
shell's own `KEYCLOAK_URL`. `product-mf/config/*.js` and
`order-mf/config/*.js` still exist and are still correct — they're used
for each app's own standalone dev/test mode — but keep both copies in
sync when a URL changes; they're not automatically derived from each
other.

## Checklist if you're setting this up fresh

1. Confirm `k8s/prod/05-ingress.yaml`'s `api.myapp.com` / `auth.myapp.com`
   hosts match your real DNS (routed via Cloudflare Tunnel — see
   `docs/CLOUDFLARE_TUNNEL.md`).
2. Confirm `CORS_ALLOWED_ORIGINS` in `k8s/prod/04-backend-services.yaml`
   (and `k8s/qa/04-backend-services.yaml`) matches your actual deployed
   frontend URL(s) exactly.
3. Confirm `keycloak/realm-export.json`'s `redirectUris` / `webOrigins`
   include your deployed shell app's URL.
4. Confirm each app's `config/config.prod.js` (and `config.qa.js`) has
   the right values for your real domains.
5. Run `scripts/deploy-cloudflare.sh` (or `deploy-prod.sh`, which calls
   it) — no URL env vars needed anymore; it builds via `cfbuild` and
   stamps `config.prod.js` automatically.
6. After deploying, open browser DevTools → Network tab on the deployed
   shell app and confirm requests to Keycloak/API go to the real domain,
   not `localhost` — the fastest way to catch a regression of this bug.
