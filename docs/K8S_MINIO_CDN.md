# Deployment Option: MinIO on Kubernetes as the CDN

A fourth way to run this project's frontends — instead of Cloudflare
Pages (`docs/CLOUDFLARE_DEPLOYMENT.md`) or nginx containers
(`k8s`'s removed `05-frontend-deployments.yaml`, see `k8s/README.md`'s
note at the bottom), **MinIO runs as a StatefulSet inside your own
Kubernetes cluster**, and serves all three frontends' static files
directly — same MinIO, same upload mechanism you already used locally via
`docker-compose.cdn.yml`, just running as part of your cluster instead of
a local Docker container.

## Why you might pick this over Cloudflare Pages

| | Cloudflare Pages | MinIO on Kubernetes |
|---|---|---|
| Global edge caching | Yes — 300+ locations | No — single region (wherever your cluster runs) |
| External SaaS dependency | Yes (Cloudflare account) | No — entirely your own infrastructure |
| Cost | Free tier, generous | Cluster compute + storage you're already paying for anyway |
| Compliance / data residency | Files pass through Cloudflare's network | Files never leave your own cluster/cloud account |
| Setup complexity | Lower (managed platform) | Higher (you operate MinIO yourself: backups, scaling, TLS) |

**Pick this option if:** you have a hard requirement to keep everything
inside your own infrastructure boundary (regulatory/compliance reasons,
no third-party SaaS allowed, or you're deploying to an air-gapped/private
cluster with no path to the public internet for Cloudflare at all).

**Otherwise, Cloudflare Pages is simpler and faster for users** — global
edge caching is a real, measurable speed benefit that a single-region
MinIO instance can't replicate no matter how you tune it.

## Architecture

```
                    Browser
                       │
        ┌──────────────┼──────────────────────┐
        │ Static files (CDN)           API calls (JWT)
        ▼                                       ▼
┌─────────────────────┐              ┌────────────────────────┐
│  Ingress / Tunnel      │              │  Ingress / Tunnel        │
│  cdn.myapp.com          │              │  api.myapp.com            │
└──────────┬─────────────┘              └───────────┬────────────┘
           │                                          │
┌──────────▼─────────────┐              ┌────────────▼────────────┐
│  minio Service           │              │  user/product/order       │
│  (k8s/08-minio.yaml)      │              │  -service (04-backend-    │
│  StatefulSet + PVC        │              │  services.yaml)            │
└──────────┬─────────────┘              └────────────┬────────────┘
           │                                          │
      (uploaded once by                     ┌─────────▼─────────┐
       Jobs, see below)                     │  postgres            │
                                              │  keycloak             │
                                              └───────────────────────┘
```

Everything here runs inside ONE Kubernetes cluster — no external CDN
provider involved at all.

## Files involved

| File | Purpose |
|---|---|
| `k8s/08-minio.yaml` | MinIO StatefulSet (with a `PersistentVolumeClaim` so uploaded files survive pod restarts), its Service, credentials Secret, and a one-time bucket-setup Job |
| `k8s/09-frontend-deploy-jobs.yaml` | Three Kubernetes Jobs — build-and-upload each frontend, run once, then exit (same idea as `docker-compose.cdn.yml`'s `*-deploy` services, just as Kubernetes Jobs instead of Compose services) |
| `k8s/05-ingress.yaml` | Already updated with an optional `cdn.myapp.com` route pointing at the `minio` Service |

## Step 1 — Build and push the frontend images

Unlike the backend services (env vars read at runtime, easy to change),
these images have their PUBLIC-facing CDN URLs baked in at BUILD time —
same rule as every other CDN option in this project. Use `Dockerfile.cdn`
in each app (not the plain `Dockerfile`, which serves via nginx forever
instead of building-and-uploading):

```bash
docker build \
  --build-arg SHELL_PUBLIC_URL=https://cdn.myapp.com/frontend-cdn/shell-app/v1/ \
  --build-arg PRODUCT_MF_URL=https://cdn.myapp.com/frontend-cdn/product-mf/v1/remoteEntry.js \
  --build-arg ORDER_MF_URL=https://cdn.myapp.com/frontend-cdn/order-mf/v1/remoteEntry.js \
  -t myregistry.io/shell-app-cdn:latest ./shell-app
docker push myregistry.io/shell-app-cdn:latest

docker build \
  --build-arg PRODUCT_MF_PUBLIC_URL=https://cdn.myapp.com/frontend-cdn/product-mf/v1/ \
  --build-arg SHELL_URL=https://cdn.myapp.com/frontend-cdn/shell-app/v1/remoteEntry.js \
  -t myregistry.io/product-mf-cdn:latest ./product-mf
docker push myregistry.io/product-mf-cdn:latest

docker build \
  --build-arg ORDER_MF_PUBLIC_URL=https://cdn.myapp.com/frontend-cdn/order-mf/v1/ \
  --build-arg SHELL_URL=https://cdn.myapp.com/frontend-cdn/shell-app/v1/remoteEntry.js \
  -t myregistry.io/order-mf-cdn:latest ./order-mf
docker push myregistry.io/order-mf-cdn:latest
```

Note: build context here is each app's OWN folder (`./shell-app`, not the
repo root) — unlike the backend Dockerfiles, these don't depend on the
Maven parent POM, so no special context is needed.

## Step 2 — Deploy MinIO

```bash
# Edit k8s/08-minio.yaml's Secret first — replace the placeholder password
kubectl apply -f k8s/08-minio.yaml
kubectl get pods -n microapp -l app=minio -w
```
Wait for the `minio-0` pod to be `Running`, and confirm the
`minio-bucket-setup` Job completed:
```bash
kubectl get jobs -n microapp
# minio-bucket-setup should show COMPLETIONS: 1/1
kubectl logs -n microapp job/minio-bucket-setup
# should end with "MinIO bucket frontend-cdn ready."
```

## Step 3 — Run the frontend deploy Jobs

```bash
kubectl apply -f k8s/09-frontend-deploy-jobs.yaml
kubectl get jobs -n microapp -w
```
All three (`shell-app-deploy`, `product-mf-deploy`, `order-mf-deploy`)
should reach `COMPLETIONS: 1/1`. Check logs for any that don't:
```bash
kubectl logs -n microapp job/shell-app-deploy
```

**Re-deploying a new version:** Jobs don't re-run automatically. To
redeploy after a code change: bump `APP_VERSION` in
`09-frontend-deploy-jobs.yaml`, rebuild+push the image with the matching
`--build-arg` URLs (new version path), delete the old completed Job
(`kubectl delete job shell-app-deploy -n microapp`), then re-apply.

## Step 4 — Expose MinIO publicly

You need `cdn.myapp.com` to actually reach the `minio` Service from the
internet. Two options, matching the pattern already established for the backend APIs:

**Option A — reuse your existing Cloudflare Tunnel** (if already using
`k8s/06-cloudflared.yaml` for the backend APIs): add a second Public
Hostname in the same tunnel's dashboard config:
| Subdomain | Domain | Service Type | URL |
|---|---|---|---|
| `cdn` | `myapp.com` | `HTTP` | `minio.microapp.svc.cluster.local:9000` |

No extra LoadBalancer cost — same mechanism as `docs/CLOUDFLARE_TUNNEL.md`,
just one more route through the same tunnel connection.

**Option B — standard Ingress + LoadBalancer** (if not using Tunnel): the
`cdn.myapp.com` rule is already present in `k8s/05-ingress.yaml` — just
point your DNS at the Ingress controller's LoadBalancer IP, same as
`api.myapp.com`/`auth.myapp.com`.

## Step 5 — Update Keycloak and backend CORS

Same requirement as every other domain change in this project:
```json
"redirectUris": ["https://cdn.myapp.com/frontend-cdn/shell-app/v1/*", ...],
"webOrigins": ["https://cdn.myapp.com", ...]
```
in `keycloak/realm-export.json`, and `CORS_ALLOWED_ORIGINS=https://cdn.myapp.com`
on each backend service in `k8s/04-backend-services.yaml`.

## Step 6 — Verify

```
https://cdn.myapp.com/frontend-cdn/shell-app/v1/index.html
```
Should load the shell, redirect to Keycloak login, and (once logged in)
successfully load `product-mf`/`order-mf` and call the real backend APIs
— functionally identical to every other deployment option in this
project, just with MinIO instead of Cloudflare/nginx/local-Docker as the
static file server.

## Operational notes specific to self-hosting MinIO

- **Backups**: `k8s/08-minio.yaml`'s `PersistentVolumeClaim` holds your
  only copy of the built frontend files. Since these are REBUILDABLE
  (just re-run Step 1-3 from source), losing this volume isn't
  catastrophic the way losing a real database would be — but plan for it.
- **Scaling**: this setup uses `replicas: 1` for MinIO (a single-node
  StatefulSet). MinIO supports distributed multi-node deployments for
  higher availability/throughput, which is a significantly more involved
  setup (4+ nodes minimum, erasure coding config) — out of scope for this
  project's reference setup, but worth knowing if you outgrow a single node.
- **TLS**: the Ingress/Tunnel handles HTTPS termination at the edge (same
  as the backend APIs) — MinIO itself is only ever reached over plain
  HTTP internally, which is fine since that traffic never leaves the cluster.
