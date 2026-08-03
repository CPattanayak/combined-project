# Production Setup — Real AWS S3 + CloudFront

This walks through setting up the real infrastructure that
`scripts/deploy-frontends-to-cdn.sh` uploads to. Unlike local testing (MinIO, one
Docker command), this needs an actual AWS account.

## 1. Create the S3 bucket

```bash
aws s3api create-bucket \
  --bucket your-frontend-cdn-bucket \
  --region us-east-1
```

Apply the public-read policy (edit the bucket name inside the file first):
```bash
# Edit k8s/s3-bucket-policy.json — replace YOUR-BUCKET-NAME with your real bucket name
aws s3api put-bucket-policy \
  --bucket your-frontend-cdn-bucket \
  --policy file://k8s/s3-bucket-policy.json
```

> Why public-read? Static JS/HTML/CSS bundles aren't secret — they run in
> every visitor's browser regardless. The alternative (private bucket +
> CloudFront Origin Access Control) is more locked-down and recommended
> for stricter environments; see "Hardening" at the bottom of this doc.

Enable CORS on the bucket (required for cross-origin `remoteEntry.js` fetches):
```bash
aws s3api put-bucket-cors \
  --bucket your-frontend-cdn-bucket \
  --cors-configuration file://minio-cdn/cors-policy.json
```
(Yes — the same CORS policy file used for MinIO works unchanged for real
S3, since it's the same S3 CORS API.)

## 2. Create a CloudFront distribution in front of the bucket

Via AWS Console (simplest for a first setup):
1. CloudFront → Create Distribution
2. Origin domain: select your S3 bucket from the dropdown
3. Origin access: **"Origin access control settings (recommended)"** —
   CloudFront will offer to update your bucket policy automatically to
   allow only CloudFront to read it (this is the "Hardening" option
   mentioned above — you can skip the public-read policy in step 1
   entirely if you do this)
4. Viewer protocol policy: **Redirect HTTP to HTTPS**
5. Cache policy: **CachingOptimized** (respects the `Cache-Control`
   headers `upload-to-cdn.js` already sets per file — `no-cache` for
   `remoteEntry.js`, `max-age=31536000` for hashed chunk files)
6. Create the distribution — note the generated domain, e.g.
   `d111111abcdef8.cloudfront.net`

(Equivalent `aws cloudfront create-distribution` CLI command exists too,
but the console wizard handles the OAC bucket-policy wiring more reliably
for a first-time setup.)

## 3. (Optional) Point a real domain at it

In your DNS provider, add a CNAME (or ALIAS/ANAME for an apex domain)
record:
```
cdn.myapp.com  →  d111111abcdef8.cloudfront.net
```
Then in CloudFront → your distribution → Settings → add `cdn.myapp.com` as
an Alternate Domain Name, and attach an ACM certificate covering that
domain (ACM certificates for CloudFront must be requested in `us-east-1`
regardless of where your bucket lives).

## 4. Get IAM credentials for uploading

Create an IAM user (or better, use OIDC-based short-lived credentials from
your CI system, e.g. GitHub Actions' `aws-actions/configure-aws-credentials`
with an IAM role — avoids long-lived access keys entirely) with this
minimal policy:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject"],
      "Resource": "arn:aws:s3:::your-frontend-cdn-bucket/*"
    }
  ]
}
```

## 5. Deploy

```bash
export CDN_BUCKET=your-frontend-cdn-bucket
export CDN_ACCESS_KEY=AKIA...
export CDN_SECRET_KEY=...
export CLOUDFRONT_URL=https://cdn.myapp.com
export APP_VERSION=v1.0.0
bash scripts/deploy-frontends-to-cdn.sh
```

## 6. Invalidate the CloudFront cache on re-deploys

If you re-deploy to the SAME `APP_VERSION` path (not recommended, but
sometimes needed for a hotfix), CloudFront's edge caches still have the
old files cached. Force a refresh:
```bash
aws cloudfront create-invalidation --distribution-id YOUR_DIST_ID --paths '/*'
```
The cleaner approach is always bumping `APP_VERSION` for every deploy
(e.g. git commit SHA or semver tag) — new paths mean CloudFront has never
cached them, so no invalidation is ever needed, and old versions remain
available at their old URLs (useful for rollback: just point the shell's
`PRODUCT_MF_URL` back at a previous version's path).

## Hardening for a real production environment

- **Origin Access Control** (mentioned in step 2) instead of a public
  bucket policy — CloudFront becomes the only thing that can read the
  bucket directly; the public internet can only reach it through
  CloudFront's caching/HTTPS layer.
- **Restrict the CORS `AllowedOrigins`** in `minio-cdn/cors-policy.json`
  from `"*"` to your actual shell domain(s) once you know them, instead of
  allowing any origin to fetch your chunks.
- **Enable CloudFront access logging** to an S3 bucket for auditing/debugging.
- **Use CI/CD** (GitHub Actions, etc.) to run `deploy-frontends-to-cdn.sh` automatically
  on merge to main, with `APP_VERSION` set to the git SHA — never deploy
  by hand from a laptop in a real production setup.
