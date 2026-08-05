# Environments: Dev → QA Cluster → Prod Cluster

This project supports three environments, each with a different CDN
backing for the frontends, but the SAME source code and SAME Module
Federation architecture throughout:

| Environment | Where it runs | Frontend CDN | Backend | Deploy command |
|---|---|---|---|---|
| **Dev** | Developer's own machine | Local MinIO (Docker) or plain dev servers | Docker Compose | `docker compose -f docker-compose.cdn.yml up -d --build` |
| **QA** | A Kubernetes cluster | MinIO (self-hosted, in-cluster) | Same Kubernetes cluster | `bash scripts/deploy-qa.sh` |
| **Prod** | A (separate) Kubernetes cluster + Cloudflare | Cloudflare Pages (global edge) | Kubernetes, exposed via Cloudflare Tunnel | `bash scripts/deploy-prod.sh` |

**QA and Prod are two SEPARATE Kubernetes clusters** (or at minimum,
separate namespaces if you're deliberately sharing one cluster — see the
note at the bottom). This project ships them as separate manifest sets —
`k8s/qa/` and `k8s/prod/` — rather than one shared set with runtime
flags, so there's no risk of accidentally applying a QA change to
production or vice versa.

## Why the frontend CDN differs between QA and Prod

- **QA** doesn't need global edge caching — a handful of testers/CI don't
  benefit from Cloudflare's 300+ edge locations, and self-hosting MinIO
  inside the same cluster as the backend keeps QA simple, fast to spin up
  and tear down, and free of any external SaaS dependency for testing.
- **Prod** genuinely benefits from Cloudflare's edge network — real
  users, geographically spread out, where latency actually matters. See
  `docs/K8S_MINIO_CDN.md`'s comparison table for the full reasoning.

Because both `webpack.prod.js` configs (in all three frontend apps)
already read their CDN URLs from environment variables rather than
hardcoding them, this difference costs nothing in code — only the
`--build-arg` values passed at image-build time differ between
`scripts/deploy-qa.sh` and `scripts/deploy-prod.sh`.

## Folder structure

```
k8s/
├── qa/     — namespace "microapp-qa", images tagged :qa
│   ├── 00-namespace.yaml  ... 04-backend-services.yaml   (same shape as before)
│   ├── 05-ingress.yaml     — routes api-qa/auth-qa/cdn-qa.myapp.com
│   ├── 08-minio.yaml        — MinIO (QA needs this — no Cloudflare Pages in QA)
│   └── 09-frontend-deploy-jobs.yaml
└── prod/   — namespace "microapp-prod", images tagged :prod
    ├── 00-namespace.yaml  ... 04-backend-services.yaml
    ├── 05-ingress.yaml     — routes api/auth.myapp.com ONLY (no cdn route)
    └── 06-cloudflared.yaml — Cloudflare Tunnel (frontend is on Pages, not here)
```

Notice `prod/` has NO `08-minio.yaml` or `09-frontend-deploy-jobs.yaml` —
production frontends never touch Kubernetes at all, they go straight to
Cloudflare Pages via `scripts/deploy-cloudflare.sh` (which
`scripts/deploy-prod.sh` calls automatically as its last step).

## Naming convention

| | QA | Prod |
|---|---|---|
| Namespace | `microapp-qa` | `microapp-prod` |
| Image tags | `:qa` | `:prod` |
| Backend API domain | `api-qa.myapp.com` | `api.myapp.com` |
| Keycloak domain | `auth-qa.myapp.com` | `auth.myapp.com` |
| Frontend CDN domain | `cdn-qa.myapp.com` (MinIO) | `shell-app.pages.dev` / your custom domain (Cloudflare Pages) |

## Running a QA deployment

```bash
REGISTRY=myregistry.io bash scripts/deploy-qa.sh
```

This single script: builds+pushes all 6 images (3 backend, 3 frontend
CDN-upload variants) tagged `:qa`, applies every `k8s/qa/*.yaml` manifest
in order, waits for MinIO and the upload Jobs to finish, then applies the
QA Ingress. See `docs/K8S_MINIO_CDN.md` for what each piece is doing
underneath.

## Running a production deployment

> ⚠️ **First time deploying to prod?** Complete the full Cloudflare setup
> (Tunnel for the backend + Pages for the frontend + the required
> Keycloak/CORS updates) BEFORE running the command below —
> `docs/PROD_CLOUDFLARE_SETUP.md` is the step-by-step checklist. Skipping
> it means login and API calls won't work even though the deploy itself
> succeeds.

```bash
REGISTRY=myregistry.io \
SHELL_PAGES_URL=https://shell-app.pages.dev \
PRODUCT_MF_PAGES_URL=https://product-mf.pages.dev \
ORDER_MF_PAGES_URL=https://order-mf.pages.dev \
bash scripts/deploy-prod.sh
```

This script **asks for explicit confirmation** (prints your current
`kubectl` context and requires typing `yes`) before touching anything —
production deploys shouldn't be one accidental keystroke away. It then:
builds+pushes the 3 backend images tagged `:prod`, applies every
`k8s/prod/*.yaml` manifest, waits for the rollout, and finally calls
`scripts/deploy-cloudflare.sh` to deploy the frontends.

## Recommended promotion flow

1. Developer builds and tests locally (`docker-compose.cdn.yml` or plain
   `docker-compose.yml`) — fastest iteration loop, no cluster needed.
2. Merge to a `develop`/`staging` branch → CI runs `scripts/deploy-qa.sh`
   automatically against the QA cluster.
3. QA team / automated tests verify against `https://cdn-qa.myapp.com/...`.
4. Once verified, merge to `main` → CI runs `scripts/deploy-prod.sh`
   (ideally with a manual approval gate before this step, given the
   confirmation prompt built into the script is a safety net for humans,
   not a substitute for a real CI approval step).

**Keep `APP_VERSION` consistent with your actual release identifier**
(git commit SHA or semver tag) across both scripts, so "QA tested build
X" and "prod is now running build X" are provably the same artifact —
see `docs/K8S_MINIO_CDN.md`'s note on this for the full reasoning.

## Keycloak: separate realms recommended

Ideally, QA and Prod use **separate Keycloak instances/realms entirely**
(not just separate `redirectUris` entries in one shared realm) — this
keeps QA test users, test data, and any deliberately-broken QA test
scenarios completely isolated from real production identities. This
project's `k8s/qa/03-keycloak.yaml` and `k8s/prod/03-keycloak.yaml` are
already independent Keycloak deployments (one per cluster/namespace) —
just make sure `keycloak/realm-export.json`'s contents are what you
actually want imported into BOTH, or maintain separate realm export files
per environment if their user/role setup should ever diverge.

## If you're sharing ONE cluster for both QA and Prod (not recommended, but possible)

Everything here still works, since `qa/` and `prod/` use different
namespaces (`microapp-qa` vs `microapp-prod`) — Kubernetes fully isolates
resources between namespaces by default (Services, Secrets, ConfigMaps
are namespace-scoped). You would still want separate `kubectl` contexts
or at minimum always double-check `kubectl config current-context` and
`-n microapp-qa` vs `-n microapp-prod` flags before running any command
by hand — the deploy scripts already target the right namespace via each
manifest's own `metadata.namespace`, but ad-hoc `kubectl` commands you run
yourself won't have that safety built in.
