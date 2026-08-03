# k8s/ — Kubernetes Deployment (plain English)

This folder holds everything needed to run the **backend half** of this
system on a real Kubernetes cluster. If you've never used Kubernetes,
here's the two-sentence version: **a Deployment says "keep N copies of
this container running, and restart it if it crashes." A Service gives
that Deployment a stable internal address other pods can call, even as
individual pods come and go. An Ingress is the one public front door that
routes outside traffic to the right internal Service based on the URL.**

## Frontends are NOT deployed here

There is deliberately no frontend Deployment/Service/Ingress routing in
this folder. All three micro-frontends (`shell-app`, `product-mf`,
`order-mf`) are served entirely from **Cloudflare Pages** —
see `../docs/CLOUDFLARE_DEPLOYMENT.md`. Cloudflare's own edge network
serves those static files directly; Kubernetes has no role in frontend
delivery in this setup, so there's nothing to define here for it. If you
ever want to go back to serving frontends from this cluster instead
(e.g. no Cloudflare account), see the note at the bottom of this file.

## Files, in the order you'd apply them

| File | What it creates | Plain-English purpose |
|---|---|---|
| `00-namespace.yaml` | Namespace `microapp` | A labeled box to keep all this project's resources grouped together |
| `01-secrets.yaml` | Secrets for DB/Keycloak passwords | **Template — replace placeholder passwords before applying** |
| `02-postgres.yaml` | 4 Postgres StatefulSets + Services | The 4 databases (user/product/order/keycloak), each with its own persistent disk |
| `03-keycloak.yaml` | Keycloak Deployment + Service | The login/JWT server |
| `04-backend-services.yaml` | 3 Spring Boot Deployments + Services | user-service, product-service, order-service |
| `05-ingress.yaml` | 1 Ingress | Public front door for the backend APIs + Keycloak ONLY (no frontend routing) |
| `06-cloudflared.yaml` | Cloudflare Tunnel Deployment (optional) | Exposes `05-ingress.yaml` to the internet WITHOUT a cloud LoadBalancer — see `../docs/CLOUDFLARE_TUNNEL.md` |

## Why StatefulSet for databases but Deployment for everything else?

A **Deployment** assumes its pods are interchangeable and disposable — if
one dies, Kubernetes starts a fresh one with a fresh identity, no problem
(this is fine for stateless things like an API, since it doesn't remember
anything between requests anyway).

A **StatefulSet** is for things that need a stable identity AND their own
persistent storage that survives restarts — a database losing its disk on
every restart would be catastrophic. Each Postgres pod here gets its own
`PersistentVolumeClaim` (see `volumeClaimTemplates` in `02-postgres.yaml`)
that sticks with it.

## The most important concept: Kubernetes DNS

Notice in `04-backend-services.yaml`:
```yaml
- name: SPRING_DATASOURCE_URL
  value: jdbc:postgresql://postgres-user:5432/userdb
```
`postgres-user` here is NOT a hostname on the public internet — it's the
**name of the Kubernetes Service** defined in `02-postgres.yaml`. Kubernetes
automatically makes every Service resolvable by name from any pod in the
same namespace — this is how `order-service` finds `product-service`
(`http://product-service:8082`) too. This completely replaces the
`localhost:PORT` URLs you use in local development — inside the cluster,
services find each other by NAME, never by `localhost`.

## Full deployment walkthrough (backend only)

```bash
# 1. Build and push each backend image
docker build -t myregistry.io/user-service:latest -f user-service/Dockerfile .
docker build -t myregistry.io/product-service:latest -f product-service/Dockerfile .
docker build -t myregistry.io/order-service:latest -f order-service/Dockerfile .
docker push myregistry.io/user-service:latest
docker push myregistry.io/product-service:latest
docker push myregistry.io/order-service:latest
```
> Note: these build commands use `.` (repo root) as context with `-f`
> pointing at each service's Dockerfile. This is required because the three
> backend services share a Maven parent POM (`../pom.xml`) that must be
> visible during the build — run these from the repo root, not from inside
> each service's own folder.

```bash
# 2. Edit 01-secrets.yaml with real passwords (never commit real secrets)

# 3. Apply everything, in order
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-secrets.yaml
kubectl apply -f k8s/02-postgres.yaml
kubectl apply -f k8s/03-keycloak.yaml
kubectl apply -f k8s/04-backend-services.yaml
kubectl apply -f k8s/05-ingress.yaml

# Optional — avoids the Ingress controller's LoadBalancer cost entirely,
# see docs/CLOUDFLARE_TUNNEL.md for the dashboard setup steps this
# depends on before applying:
kubectl apply -f k8s/06-cloudflared.yaml

# 4. Watch it come up
kubectl get pods -n microapp -w
```

Then deploy the frontends separately to Cloudflare Pages —
`bash scripts/deploy-cloudflare.sh` from the repo root, see
`../docs/CLOUDFLARE_DEPLOYMENT.md` for the full walkthrough.

## Before this actually works, also update:

1. **`keycloak/realm-export.json`** — change `redirectUris` and
   `webOrigins` from `http://localhost:3000/*` to your real Cloudflare
   Pages URL(s) (e.g. `https://shell-app.pages.dev/*`, or your custom
   domain) — see `../docs/CLOUDFLARE_DEPLOYMENT.md` step 4.
2. **`03-keycloak.yaml`'s ConfigMap** — replace the placeholder realm JSON
   with the real contents of `keycloak/realm-export.json`
   (`kubectl create configmap keycloak-realm --from-file=../keycloak/realm-export.json -n microapp --dry-run=client -o yaml` generates this for you).
3. Each backend's `CORS_ALLOWED_ORIGINS` (in `04-backend-services.yaml`) —
   add your real Cloudflare Pages URL(s).
4. Your DNS provider — point `api.myapp.com` and `auth.myapp.com` at
   either your Ingress controller's external IP (standard LoadBalancer
   approach) OR leave DNS to Cloudflare Tunnel's automatic routing if
   using `06-cloudflared.yaml` instead (see `../docs/CLOUDFLARE_TUNNEL.md`).
5. Install an Ingress controller (e.g. `ingress-nginx`) and `cert-manager`
   (for automatic HTTPS) in your cluster if they aren't already there —
   `05-ingress.yaml` assumes both exist. If using Cloudflare Tunnel,
   `cert-manager` is optional — Cloudflare terminates HTTPS for you at
   their edge.

## Scaling

Everything except the databases is a plain Deployment, so scaling any
backend service independently is just:
```bash
kubectl scale deployment product-service --replicas=5 -n microapp
```
Frontend scaling isn't a Kubernetes concern anymore in this setup —
Cloudflare Pages' edge network handles that automatically regardless of traffic.

## If you'd rather NOT use Cloudflare Pages for frontends

This project's earlier history (see chat context / git history if
tracked) had a `05-frontend-deployments.yaml` defining nginx
Deployments+Services for `shell-app`/`product-mf`/`order-mf`, plus wider
Ingress rules routing `/`, `/product-mf/`, `/order-mf/` to them. That
approach still works and is a valid alternative if you don't want a
Cloudflare dependency — see `docker-compose.prod.yml` at the repo root for
the equivalent single-machine version of that pattern (nginx-served
frontend containers), which you could adapt into Kubernetes manifests
following the same shape as `04-backend-services.yaml`'s Deployment+Service
pairs, using each app's `Dockerfile` (not `Dockerfile.cdn`) to build the
images.
