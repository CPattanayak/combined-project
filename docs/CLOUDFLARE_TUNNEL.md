# Cloudflare Tunnel — Expose Backend APIs Without a LoadBalancer

> 💡 **For production specifically**, `docs/PROD_CLOUDFLARE_SETUP.md` is
> the complete step-by-step checklist combining THIS doc's Tunnel setup
> with the Cloudflare Pages frontend setup in one place, in the right
> order. Read this doc for the underlying mechanism/reasoning; use that
> one as your actual runbook.

**The problem this solves:** if your frontends are on Cloudflare Pages
(`docs/CLOUDFLARE_DEPLOYMENT.md`) but your backend APIs
(`user-service`/`product-service`/`order-service`, behind
`k8s/05-ingress.yaml`) are still in Kubernetes, a standard Ingress
controller's Service is usually type `LoadBalancer` — most cloud
providers (AWS, GCP, Azure) charge a recurring fee per LoadBalancer
(roughly $18-25/month each), purely for the privilege of having a public
IP. Cloudflare Tunnel removes that cost entirely by having your cluster
make an OUTBOUND connection to Cloudflare instead of exposing an inbound one.

## How it works, in one sentence

`cloudflared` (a small pod running in your cluster) connects OUT to
Cloudflare's edge network. Cloudflare's edge receives public HTTPS
requests (`https://api.myapp.com/api/products`) and forwards them down
that existing outbound connection to wherever you configured internally
— no public IP or open inbound port needed on your cluster at all.

## Step 1 — Create the tunnel in the Cloudflare dashboard

1. Cloudflare dashboard → **Zero Trust** → **Networks** → **Tunnels**
2. **Create a tunnel** → name it (e.g. `microapp-backend`)
3. Choose **"Docker"** or **"Kubernetes"** as the connector type when
   prompted — either works, since `k8s/06-cloudflared.yaml` just runs the
   same `cloudflared` container as a Deployment
4. Copy the **tunnel token** shown — you'll need it in Step 2

## Step 2 — Store the token as a Kubernetes Secret

```bash
kubectl create secret generic cf-tunnel \
  --from-literal=token=YOUR_TUNNEL_TOKEN \
  -n microapp
```

## Step 3 — Configure public hostname routing (still in the dashboard)

Still in the Tunnel's configuration screen, add a **Public Hostname**:

| Setting | Value |
|---|---|
| Subdomain | `api` |
| Domain | `myapp.com` |
| Service Type | `HTTP` |
| URL | `microapp-ingress-nginx-controller.microapp.svc.cluster.local:80` |

That URL is the **internal cluster DNS name** of your ingress-nginx
controller's Service — adjust the namespace/name to match whatever your
actual ingress-nginx installation created (check with `kubectl get svc -A
| grep ingress-nginx`). This tells Cloudflare: "when someone hits
`https://api.myapp.com/anything`, forward it through the tunnel to this
internal address" — which is your EXISTING Ingress
(`k8s/05-ingress.yaml`), completely unchanged, just reached a different way.

You can add multiple Public Hostnames in the same tunnel if you want
separate subdomains for Keycloak too (e.g. `auth.myapp.com` →
`keycloak.microapp.svc.cluster.local:8080`).

## Step 4 — Change the Ingress controller's Service to ClusterIP

This is the actual cost-saving step. Find how your ingress-nginx was
installed (commonly via Helm) and change its Service type:

```bash
kubectl edit svc <your-ingress-nginx-controller-service> -n <its-namespace>
```
Change `type: LoadBalancer` to `type: ClusterIP`. This removes the cloud
provider's LoadBalancer resource (and its recurring charge) — the
controller is now only reachable from INSIDE the cluster, which is
exactly what `cloudflared` needs, since it's also running inside the cluster.

If you installed ingress-nginx via Helm, the cleaner way is re-running the
install with the right value instead of editing the Service directly:
```bash
helm upgrade ingress-nginx ingress-nginx/ingress-nginx \
  --set controller.service.type=ClusterIP \
  -n <its-namespace>
```

## Step 5 — Deploy cloudflared

```bash
kubectl apply -f k8s/06-cloudflared.yaml
kubectl get pods -n microapp -l app=cloudflared
```
Once running, check the Cloudflare dashboard's Tunnel page — it should
show the tunnel as **Healthy** with 2 connectors (matching `replicas: 2`
in `06-cloudflared.yaml`).

## Step 6 — Test it

```bash
curl https://api.myapp.com/api/products/health
```
Should return `"product-service is up"` — the same response you'd get
hitting it directly inside the cluster, just routed through Cloudflare's
edge with zero LoadBalancer cost.

## Step 7 — Update CORS and Keycloak (same as any domain change)

- Backend `CORS_ALLOWED_ORIGINS` → add your Cloudflare Pages frontend
  URLs (`https://shell-app.pages.dev`, or your custom domain)
- `keycloak/realm-export.json` → if Keycloak is also behind this tunnel
  at `auth.myapp.com`, update `issuer-uri`/`jwk-set-uri` references
  accordingly wherever they're configured (see `docs/CDN_DEPLOYMENT.md`'s
  notes on this)

## Cost comparison

| | Standard LoadBalancer | Cloudflare Tunnel |
|---|---|---|
| Monthly cost | ~$18-25/mo per LoadBalancer (cloud provider charge) | Free (Cloudflare Tunnel has no charge on the free/pro plans) |
| Public IP needed | Yes | No |
| Inbound firewall rules needed | Yes | No — cluster makes outbound-only connections |
| DDoS protection | Depends on cloud provider's offering | Included (Cloudflare's edge absorbs it) |
| Setup complexity | Lower (mostly automatic via Ingress controller) | Slightly more manual (dashboard tunnel config) |

For a project at this scale (3 backend services, moderate traffic), this
is a meaningful, close-to-total elimination of what's often the single
largest recurring infrastructure cost in a small Kubernetes deployment.
