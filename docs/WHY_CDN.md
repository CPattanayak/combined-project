# Why CDN Instead of Containers, for Frontends Specifically

This is the reasoning behind this project's architecture — see the main
microservice-project's chat history for the full comparison table this
summarizes.

## The core distinction

`shell-app`, `product-mf`, and `order-mf` are **pure static output** once
built — `npm run build` produces HTML/JS/CSS files that never change per
request. There is no server-side logic in them at all (no SSR, no
per-request computation). That makes them fundamentally different from
`user-service`/`product-service`/`order-service`, which DO need a running
server (database connections, JWT validation, business logic).

Running a container (nginx) to serve files that never change is paying for
compute you don't need — you're reinventing a slower, single-location,
self-maintained CDN.

## Speed

- **Edge locations**: a CDN has 100-300+ points of presence globally; a
  container behind one Ingress/Load Balancer serves from one (or a
  handful of) regions. Users far from your cluster pay real latency.
- **No cold starts**: static files are always "warm" on a CDN; pods
  scaling up/down or restarting cause latency blips a CDN never has.
- **Caching is the CDN's whole job**: `remoteEntry.js` and hashed chunk
  files get cached at the edge automatically, following the
  `Cache-Control` headers this project's `upload-to-cdn.js` sets.

## Cost

- **Idle cost**: a container Deployment costs money 24/7 whether anyone
  visits or not (reserved CPU/memory × replicas × always-on). A CDN's
  storage cost for a few MB of JS is pennies/month, and bandwidth is
  usage-based — near-zero at low traffic.
- **Scaling**: a traffic spike on a containerized frontend means
  Kubernetes scaling up more pods (more compute cost). A CDN just serves
  more cached copies from edge nodes — the origin (S3/MinIO) barely
  notices, and cost barely moves.
- **Ops overhead**: no nginx configs, no Deployment/Service/health-check
  YAML, no image builds for the frontend layer at all in the MinIO/S3
  approach — just upload files.

## When containers still make sense for a "frontend"

Only if you need real server-side logic in that layer: server-side
rendering (SSR), per-request A/B test assignment done server-side, or
dynamic HTML injection based on request context. None of that applies to
this project's Module Federation micro-frontends — they're client-side
SPAs where the browser does all the rendering after receiving static files.

## Summary

| | Container (nginx) | CDN (MinIO local / S3+CloudFront prod) |
|---|---|---|
| Idle cost | Non-zero, always | Near-zero |
| Global latency | One/few regions | 100+ edge locations |
| Cache-busting | Manual header config | Built-in, this project sets it via `Cache-Control` in `upload-to-cdn.js` |
| Ops surface | Dockerfile + nginx.conf + Deployment/Service + health checks | Upload script + bucket policy |
| Right fit for | Server-side logic (SSR, APIs) | Static SPA output (this project's frontends) |

This project's backends stay containerized/Kubernetes-deployed — CDN
delivery is a frontend-specific optimization, not a universal replacement
for containers.
