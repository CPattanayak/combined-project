# k8s/ — Kubernetes Deployment (plain English)

This folder holds everything needed to run the whole system on a real
Kubernetes cluster instead of your laptop. If you've never used Kubernetes,
here's the two-sentence version: **a Deployment says "keep N copies of this
container running, and restart it if it crashes." A Service gives that
Deployment a stable internal address other pods can call, even as
individual pods come and go. An Ingress is the one public front door that
routes outside traffic to the right internal Service based on the URL.**

## Files, in the order you'd apply them

| File | What it creates | Plain-English purpose |
|---|---|---|
| `00-namespace.yaml` | Namespace `microapp` | A labeled box to keep all this project's resources grouped together |
| `01-secrets.yaml` | Secrets for DB/Keycloak passwords | **Template — replace placeholder passwords before applying** |
| `02-postgres.yaml` | 4 Postgres StatefulSets + Services | The 4 databases (user/product/order/keycloak), each with its own persistent disk |
| `03-keycloak.yaml` | Keycloak Deployment + Service | The login/JWT server |
| `04-backend-services.yaml` | 3 Spring Boot Deployments + Services | user-service, product-service, order-service |
| `05-frontend-deployments.yaml` | 3 nginx Deployments + Services | shell-app, product-mf, order-mf (pre-built static files) |
| `06-ingress.yaml` | 1 Ingress | The public front door, routing by path/subdomain to everything above |

## Why StatefulSet for databases but Deployment for everything else?

A **Deployment** assumes its pods are interchangeable and disposable — if
one dies, Kubernetes starts a fresh one with a fresh identity, no problem
(this is fine for stateless things like a web server or API, since they
don't remember anything between requests anyway).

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

## The most important concept: build-time URLs for the frontends

Unlike the backend services (which read config via environment variables
AT RUNTIME, easy to change), the three frontend apps are **static files**
(pre-built HTML/JS/CSS) — their Module Federation URLs
(`PRODUCT_MF_URL`, `SHELL_URL`, etc.) get baked in **when the Docker image
is built**, not when the pod starts. This is why you'll see `ARG`/`ENV` in
each frontend's `Dockerfile`, set via `--build-arg` at build time — see the
build commands below. If you ever need to point at a different domain,
you must rebuild and push a new image; you can't just change a Kubernetes
environment variable for these three.

## Full deployment walkthrough

```bash
# 1. Build and push each image (repeat for order-mf, user-service, etc.)
docker build \
  --build-arg SHELL_PUBLIC_URL=https://myapp.com/ \
  --build-arg PRODUCT_MF_URL=https://myapp.com/product-mf/remoteEntry.js \
  --build-arg ORDER_MF_URL=https://myapp.com/order-mf/remoteEntry.js \
  -t myregistry.io/shell-app:latest ./shell-app
docker push myregistry.io/shell-app:latest

docker build \
  --build-arg PRODUCT_MF_PUBLIC_URL=https://myapp.com/product-mf/ \
  --build-arg SHELL_URL=https://myapp.com/remoteEntry.js \
  -t myregistry.io/product-mf:latest ./product-mf
docker push myregistry.io/product-mf:latest

docker build \
  --build-arg ORDER_MF_PUBLIC_URL=https://myapp.com/order-mf/ \
  --build-arg SHELL_URL=https://myapp.com/remoteEntry.js \
  -t myregistry.io/order-mf:latest ./order-mf
docker push myregistry.io/order-mf:latest

docker build -t myregistry.io/user-service:latest -f user-service/Dockerfile .
docker build -t myregistry.io/product-service:latest -f product-service/Dockerfile .
docker build -t myregistry.io/order-service:latest -f order-service/Dockerfile .
docker push myregistry.io/user-service:latest
docker push myregistry.io/product-service:latest
docker push myregistry.io/order-service:latest

# 2. Edit 01-secrets.yaml with real passwords (never commit real secrets)

# 3. Apply everything, in order
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-secrets.yaml
kubectl apply -f k8s/02-postgres.yaml
kubectl apply -f k8s/03-keycloak.yaml
kubectl apply -f k8s/04-backend-services.yaml
kubectl apply -f k8s/05-frontend-deployments.yaml
kubectl apply -f k8s/06-ingress.yaml

# 4. Watch it come up
kubectl get pods -n microapp -w
```

## Before this actually works, also update:

1. **`keycloak/realm-export.json`** — change `redirectUris` and
   `webOrigins` from `http://localhost:3000/*` to `https://myapp.com/*`
   (currently still dev-only values).
2. **`03-keycloak.yaml`'s ConfigMap** — replace the placeholder realm JSON
   with the real contents of `keycloak/realm-export.json`
   (`kubectl create configmap keycloak-realm --from-file=../keycloak/realm-export.json -n microapp --dry-run=client -o yaml` generates this for you).
3. Your DNS provider — point `myapp.com`, `api.myapp.com`, and
   `auth.myapp.com` at your Ingress controller's external IP.
4. Install an Ingress controller (e.g. `ingress-nginx`) and `cert-manager`
   (for automatic HTTPS) in your cluster if they aren't already there —
   this file assumes both exist.

## Scaling

Everything except the databases is a plain Deployment, so scaling any
piece independently is just:
```bash
kubectl scale deployment product-service --replicas=5 -n microapp
```
This is one of the core payoffs of microservices + micro-frontends: if
Products traffic spikes but Orders doesn't, you scale `product-service`
and `product-mf` alone, without touching anything else.
