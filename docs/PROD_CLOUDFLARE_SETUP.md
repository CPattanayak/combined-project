# Production Cloudflare Setup — Complete Step-by-Step

This is the single authoritative walkthrough for everything you need to
configure in Cloudflare for **production**. It combines two genuinely
separate Cloudflare features that are easy to conflate:

1. **Cloudflare Tunnel** — exposes your Kubernetes-hosted **backend APIs**
   (`api.myapp.com`, `auth.myapp.com`) to the internet without a
   LoadBalancer
2. **Cloudflare Pages** — hosts your **frontend** static files
   (`shell-app`, `product-mf`, `order-mf`) on Cloudflare's global edge

Do both, in order, before running `scripts/deploy-prod.sh` for real.

---

## Part A — Cloudflare Tunnel (backend APIs)

### A1. Confirm you're pointed at the PRODUCTION cluster

```bash
kubectl config current-context
```
Double-check this says your prod cluster, not QA — the next commands are
cluster-specific.

### A2. Create the tunnel (one-time setup)

1. Cloudflare dashboard → **Zero Trust** → **Networks** → **Tunnels**
2. **Create a tunnel** → name it (e.g. `microapp-prod`)
3. Choose **Kubernetes** (or Docker — either connector type works, both
   just run the same `cloudflared` container)
4. Copy the **tunnel token** shown

### A3. Store the token as a Kubernetes Secret in the PROD namespace

```bash
kubectl create secret generic cf-tunnel \
  --from-literal=token=YOUR_TUNNEL_TOKEN \
  -n microapp-prod
```

### A4. Find your actual ingress-nginx Service name

```bash
kubectl get svc -A | grep ingress-nginx
```
Example output:
```
NAMESPACE       NAME                        TYPE           PORT(S)
ingress-nginx   ingress-nginx-controller    LoadBalancer   80:31234/TCP,443:31235/TCP
```
Your internal URL is built as:
```
<NAME>.<NAMESPACE>.svc.cluster.local:<HTTP-PORT>
```
Using the example above: `ingress-nginx-controller.ingress-nginx.svc.cluster.local:80`

**Use YOUR actual output, not this example** — the name/namespace depends
entirely on how you installed ingress-nginx.

### A5. Add Public Hostnames in the Tunnel dashboard

Still on the Tunnel's configuration screen, add **two** entries (both
point at the same internal Ingress — your one Ingress resource routes by
hostname internally once the request arrives):

| Subdomain | Domain | Service Type | URL |
|---|---|---|---|
| `api` | `myapp.com` | `HTTP` | *(your A4 result)* |
| `auth` | `myapp.com` | `HTTP` | *(your A4 result — same value)* |

### A6. Change ingress-nginx's Service to ClusterIP (the actual cost-saving step)

```bash
helm upgrade ingress-nginx ingress-nginx/ingress-nginx \
  --set controller.service.type=ClusterIP \
  -n ingress-nginx
```
(Adjust release name/namespace to match your real install. If you didn't
install via Helm, `kubectl edit svc <name> -n <namespace>` and change
`type: LoadBalancer` to `type: ClusterIP` directly.)

### A7. Deploy cloudflared to the prod cluster

```bash
kubectl apply -f k8s/prod/06-cloudflared.yaml
kubectl get pods -n microapp-prod -l app=cloudflared
```
Confirm the Cloudflare dashboard's Tunnel page shows **Healthy**.

### A8. Test

```bash
curl https://api.myapp.com/api/products/health
```
Should return `"product-service is up"`.

---

## Part B — Cloudflare Pages (frontend)

### B1. Deploy the frontends (creates the Pages projects automatically)

```bash
SHELL_PAGES_URL=https://shell-app.pages.dev \
PRODUCT_MF_PAGES_URL=https://product-mf.pages.dev \
ORDER_MF_PAGES_URL=https://order-mf.pages.dev \
bash scripts/deploy-cloudflare.sh
```
This is the FIRST time you can use `*.pages.dev` — those free subdomains
are auto-created by `wrangler pages deploy`, no manual dashboard step needed.

### B2. (Optional but recommended) Map a real custom domain

If you want `https://app.myapp.com` instead of `https://shell-app.pages.dev`:

1. Cloudflare dashboard → **Pages** → `shell-app` project → **Custom domains** → **Set up a custom domain**
2. Enter `app.myapp.com` → Cloudflare configures DNS + SSL automatically
   (since your domain is already on Cloudflare)
3. Re-run deploy with the real domain so the Module Federation URLs baked
   into the build match what you're actually serving from:
   ```bash
   SHELL_PAGES_URL=https://app.myapp.com \
   PRODUCT_MF_PAGES_URL=https://product-mf.pages.dev \
   ORDER_MF_PAGES_URL=https://order-mf.pages.dev \
   bash scripts/deploy-cloudflare.sh
   ```
   (You can map custom domains for `product-mf`/`order-mf` too, following
   the same steps — optional, since users never see those URLs directly,
   only the shell's.)

---

## Part C — Wire it all together (required, do this last)

Two config updates are required for login and API calls to actually
work, regardless of whether you used `*.pages.dev` or custom domains:

### C1. Update Keycloak's allowed origins

Edit `keycloak/realm-export.json`:
```json
"redirectUris": [
  "http://localhost:3000/*",
  "https://shell-app.pages.dev/*"
],
"webOrigins": [
  "http://localhost:3000",
  "https://shell-app.pages.dev"
]
```
Replace `https://shell-app.pages.dev` with your real B1/B2 domain. Keep
the `localhost:3000` entries if you still want local dev to work.

If prod Keycloak is already running (from an earlier `deploy-prod.sh`
run), you can't just re-apply the realm-export ConfigMap — Keycloak's
`--import-realm` only imports on first boot with an empty database. Add
the URLs directly instead: Keycloak Admin Console → your prod Keycloak →
Clients → `microapp-frontend` → Access settings → add the URLs there.

### C2. Update backend CORS

Edit `k8s/prod/04-backend-services.yaml` — each of the three services has
a `CORS_ALLOWED_ORIGINS` env var (currently a placeholder):
```yaml
- name: CORS_ALLOWED_ORIGINS
  value: "https://shell-app.pages.dev"
```
Replace with your real B1/B2 domain, then re-apply:
```bash
kubectl apply -f k8s/prod/04-backend-services.yaml
kubectl rollout status deployment/product-service -n microapp-prod
```
(Repeat the rollout-status check for `user-service` and `order-service`.)

---

## Full checklist, start to finish

- [ ] A1 — confirmed `kubectl` context is prod
- [ ] A2 — tunnel created in dashboard, token copied
- [ ] A3 — token stored as `cf-tunnel` Secret in `microapp-prod`
- [ ] A4 — real ingress-nginx Service name found via `kubectl get svc -A`
- [ ] A5 — `api` and `auth` Public Hostnames added in Tunnel dashboard
- [ ] A6 — ingress-nginx Service changed to `ClusterIP`
- [ ] A7 — `k8s/prod/06-cloudflared.yaml` applied, Tunnel shows Healthy
- [ ] A8 — `curl https://api.myapp.com/api/products/health` succeeds
- [ ] B1 — `scripts/deploy-cloudflare.sh` run, 3 Pages projects live
- [ ] B2 — (optional) custom domain mapped, redeployed with matching URLs
- [ ] C1 — `keycloak/realm-export.json` (or live Admin Console) has the real frontend domain
- [ ] C2 — `k8s/prod/04-backend-services.yaml`'s `CORS_ALLOWED_ORIGINS` updated and re-applied

Once every box is checked, `scripts/deploy-prod.sh` (or a fresh run of
it) should produce a fully working production environment — real login,
real CRUD, real global-edge-cached frontend delivery.
