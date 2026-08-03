# CDN-Delivered Micro-Frontends + Containerized Backend Microservices

This document explains the **combined architecture**: real Spring Boot
backend microservices (unchanged from the rest of this project) paired
with micro-frontends delivered via a CDN instead of long-running frontend
containers.

## The split, in one sentence

**Anything with real server-side logic stays in a container** (the 3
Spring Boot services, Postgres, Keycloak). **Anything that's just static
files after `npm run build` moves to a CDN** (`shell-app`, `product-mf`,
`order-mf`) — MinIO locally, S3+CloudFront in production.

## Architecture diagram

```
                         Browser
                            │
              ┌─────────────┴─────────────┐
              │                             │
     Static files (CDN)              API calls (JWT-authenticated)
              │                             │
   ┌──────────▼──────────┐      ┌───────────▼────────────┐
   │  MinIO (local) /      │      │  user-service    :8081  │
   │  S3+CloudFront (prod) │      │  product-service  :8082 │
   │                        │      │  order-service    :8083 │
   │  - shell-app/          │      └───────────┬────────────┘
   │  - product-mf/         │                  │
   │  - order-mf/           │        ┌─────────▼─────────┐
   │  (all as static        │        │  Postgres           │
   │   HTML/JS/CSS)         │        │  Keycloak            │
   └────────────────────────┘        └─────────────────────┘
   No frontend containers            Containers, same as before —
   running once uploaded             this half is UNCHANGED
```

## Why this split, specifically

- `shell-app`/`product-mf`/`order-mf` are pure client-side React SPAs —
  Module Federation + Redux + Formik all run entirely in the browser.
  There's no reason to pay for a running server process (nginx container)
  to hand out files that never change per-request. See `docs/WHY_CDN.md`
  (carried over from the CDN-only companion project) for the full
  cost/speed comparison.
- `user-service`/`product-service`/`order-service` genuinely need a
  running server: database connections, JWT signature validation,
  business logic, inter-service calls (`order-service` → `product-service`).
  None of that can move to a CDN — a CDN only serves static files, it
  can't run Java code or talk to Postgres.

## What changed vs. the container-only version of this project

**Nothing in `user-service`/`product-service`/`order-service`'s Java code.**
Their `application.yml` files already read `CORS_ALLOWED_ORIGINS` from an
environment variable (see `docker-compose.cdn.yml`), so widening CORS to
include MinIO's origin (`http://localhost:9000`) required zero code changes.

**Nothing in `webpack.prod.js` for any of the 3 frontends.** They already
read `SHELL_PUBLIC_URL`/`PRODUCT_MF_URL`/`ORDER_MF_URL`/etc. from
environment variables — pointing those at a MinIO/CloudFront URL instead
of a Kubernetes Service URL is just a different value for the same
variables. This was true even before this combined project existed; it's
the reason "add CDN support" didn't require touching any Module Federation
config.

**New additions, specifically for CDN delivery:**
- `*/scripts/upload-to-cdn.js` — uploads each app's `dist/` folder to an
  S3-compatible bucket (MinIO or real S3) using the AWS SDK
- `*/Dockerfile.cdn` — builds and uploads, then exits (vs. the existing
  `Dockerfile`, which builds and serves via nginx forever — both remain
  available; pick whichever deployment style fits your environment)
- `docker-compose.cdn.yml` — the combined local setup: real backends +
  MinIO + build-and-upload frontend jobs
- `minio-cdn/cors-policy.json`, `k8s/s3-bucket-policy.json` — CDN
  infrastructure config (local MinIO and real AWS respectively)
- `scripts/deploy-frontends-to-minio.sh` / `deploy-frontends-to-cdn.sh` —
  manual deploy scripts for local/prod

**One real code change was needed:** `shell-app/src/App.jsx`'s logout
button had a hardcoded `redirectUri: "http://localhost:3000"`. Since the
shell can now be served from a CDN URL that varies by environment (MinIO
locally, CloudFront in prod), this was changed to use
`window.location.origin + window.location.pathname` — see the comment at
that line for the full explanation.

**One config change was needed:** `keycloak/realm-export.json`'s
`redirectUris`/`webOrigins` needed the MinIO origin
(`http://localhost:9000`) added alongside the existing `localhost:3000`,
since Keycloak refuses to redirect back to any origin it wasn't explicitly
told about — regardless of what the app's own code requests.

## Running the combined setup locally

```bash
docker compose -f docker-compose.cdn.yml up -d --build
```

This single command starts: Postgres, Keycloak, all 3 backend services,
MinIO, and builds+uploads all 3 frontends. Wait for the `*-deploy`
containers to finish (they exit with status 0 on success — check with
`docker compose -f docker-compose.cdn.yml ps`), then open:

```
http://localhost:9000/frontend-cdn/shell-app/local/index.html
```

You should be redirected to the real Keycloak login page (same as the
container-only setup), log in with `testuser`/`password123`, and land on
the real Products list — this time, the shell/product-mf/order-mf JS was
all fetched from MinIO, while every API call still goes to the real
containerized backend services. Full CRUD (List/Detail/Create/Update),
Formik validation, and JWT auth all work identically to the container-only
version — only the delivery mechanism for the frontend files changed.

## Moving to real production

```bash
export CDN_BUCKET=my-real-bucket
export CDN_ACCESS_KEY=AKIA...
export CDN_SECRET_KEY=...
export CLOUDFRONT_URL=https://cdn.myapp.com
export APP_VERSION=v1.0.0
bash scripts/deploy-frontends-to-cdn.sh
```

This deploys ONLY the frontends. The backends still deploy via the
existing Kubernetes path — see `k8s/README.md` — completely unaffected by
any of this. You'd also need to:
1. Set up the real S3 bucket + CloudFront distribution — see
   `docs/PRODUCTION.md` for the full walkthrough (bucket policy, CORS,
   IAM permissions, CloudFront config)
2. Update `keycloak/realm-export.json`'s `redirectUris`/`webOrigins` to
   include your real CloudFront domain
3. Update each backend's `CORS_ALLOWED_ORIGINS` (in `k8s/04-backend-services.yaml`
   or wherever you set production env vars) to include the CloudFront domain

## Which Dockerfile should I use for the frontends?

| | `Dockerfile` (nginx) | `Dockerfile.cdn` (build+upload) |
|---|---|---|
| Result | Long-running container serving files | Builds, uploads to CDN, exits |
| Use with | `docker-compose.prod.yml` | `docker-compose.cdn.yml`, `scripts/deploy-*.sh`, Cloudflare Pages (`scripts/deploy-cloudflare.sh`) — note: Kubernetes (`k8s/`) no longer deploys frontends at all in this project, see `k8s/README.md` |
| Idle cost | Non-zero (always-on pod/container) | Near-zero (only pay for CDN storage/bandwidth) |
| When to pick | If you want everything on one infra platform (all Kubernetes, no external CDN dependency) | If you want the cost/speed benefits described in `docs/WHY_CDN.md` |

Both remain fully supported in this project — pick whichever matches your
actual deployment target.
