# Architecture — How Module Federation + CDN Fit Together

## The mechanism, step by step

1. **Each app builds independently.** `webpack.prod.js` in each of
   `shell-app`/`product-mf`/`order-mf` runs `ModuleFederationPlugin`,
   producing a `remoteEntry.js` manifest file plus one or more content-hashed
   chunk files (`main.a1b2c3.js`, etc.) in that app's own `dist/` folder.

2. **`publicPath` tells the BROWSER where to fetch chunks from.** This is
   the critical setting:
   ```js
   output: {
     publicPath: `${PUBLIC_CDN_URL}/product-mf/${APP_VERSION}/`,
   }
   ```
   Webpack bakes this URL prefix into the built JS itself — every dynamic
   `import()` and every Module Federation remote lookup uses this prefix
   to know where to fetch the next chunk from. This is NOT read at
   runtime from a server; it's compiled into the static files during
   `npm run build`.

3. **`remotes` tells the HOST where to find OTHER apps' manifests:**
   ```js
   // shell-app's webpack.prod.js
   remotes: {
     productMf: `productMf@${PRODUCT_MF_URL}`,
   }
   ```
   At runtime, when the shell's code does `import("productMf/ProductApp")`,
   the Module Federation runtime fetches `PRODUCT_MF_URL` (e.g.
   `https://cdn.myapp.com/product-mf/v1.0.0/remoteEntry.js`), which is
   just a small JS file describing what chunks to load next and from
   where — no server-side computation involved, it's a static file fetch
   like any other.

4. **`upload-to-cdn.js` uploads the whole `dist/` folder, preserving this
   URL scheme.** The files get uploaded to a bucket path
   (`product-mf/v1.0.0/...`) that EXACTLY matches what `publicPath` told
   the browser to expect — this alignment is what makes it work. If the
   upload path and `publicPath` ever disagree, you get 404s on chunk fetches.

5. **CORS makes cross-origin fetches legal.** The shell (say,
   `cdn.myapp.com/shell-app/...`) fetching `product-mf`'s files from the
   same CDN domain doesn't strictly need CORS if they're under the same
   origin — but if you ever split apps across different domains/buckets,
   or during local testing where MinIO's port (`:9000`) differs from
   wherever else you might serve HTML from, CORS headers are required.
   `minio-cdn/cors-policy.json` handles this.

## Why versioned paths (`APP_VERSION`) matter

```
frontend-cdn/
├── shell-app/
│   ├── v1.0.0/remoteEntry.js
│   └── v1.1.0/remoteEntry.js   ← new deploy, old one still exists
├── product-mf/
│   └── v1.0.0/remoteEntry.js
```

Because each deploy goes to a NEW path (rather than overwriting
`shell-app/latest/`), you get for free:
- **Instant rollback**: point the shell's `PRODUCT_MF_URL` env var back
  at an older version's path and redeploy just the shell — no rebuild of
  product-mf needed.
- **No cache invalidation needed on the CDN** — a URL that's never existed
  before can't be stale in any cache.
- **Independent deploy cadence** — `product-mf` can ship v1.5.0 without
  `order-mf` or `shell-app` needing to redeploy at all, as long as the
  shell's env vars get updated to point at the new URL when you're ready
  to cut over.

## What the shell needs to know, and when

The shell's `PRODUCT_MF_URL`/`ORDER_MF_URL` are baked in at THE SHELL'S
build time (via `webpack.prod.js` reading `process.env`), not looked up
dynamically at runtime. This means: deploying a new version of `product-mf`
does NOT automatically make the live shell use it — you must also rebuild
and redeploy the shell with updated env vars pointing at the new version.
This is a deliberate, explicit coupling (prevents an untested `product-mf`
version from silently going live under an already-deployed shell) — if you
want automatic "always use latest" behavior instead, point the URLs at a
stable `latest/` path instead of a version-specific one, accepting the
cache-invalidation tradeoff described in `docs/PRODUCTION.md`.
