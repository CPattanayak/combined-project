/**
 * upload-to-cdn.js
 *
 * Uploads this app's built `dist/` folder to an S3-compatible bucket —
 * MinIO locally, real AWS S3 in production. THE SAME SCRIPT WORKS FOR
 * BOTH, because MinIO implements the S3 API. Only the environment
 * variables change between local and prod (see docker-compose.yml for
 * local values, docs/PRODUCTION.md for prod values).
 *
 * This is the actual mechanism behind "MinIO acts as a local CDN" — it's
 * not a simulation or a mock, it's the real upload code your CI pipeline
 * would run in production, just pointed at a local S3-compatible server
 * instead of AWS.
 */

const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const fs = require("fs");
const path = require("path");
const mime = require("mime-types");

const {
  CDN_ENDPOINT,      // http://minio:9000 locally, undefined for real AWS (SDK infers it)
  CDN_BUCKET,         // "frontend-cdn" locally, your real bucket name in prod
  CDN_ACCESS_KEY,
  CDN_SECRET_KEY,
  CDN_REGION = "us-east-1",
  APP_NAME = "product-mf",       // subfolder in the bucket this app's files live under
  APP_VERSION = "latest",         // subfolder for this specific build — enables versioned deploys
  // FIX (see docs/RUNTIME_URL_FIX.md): which config/config.<APP_ENV>.js
  // to stamp onto dist/config.js right before upload. This is a RUN-time
  // env var (set on the Job/container that runs `npm run deploy`, e.g.
  // k8s/qa/09-frontend-deploy-jobs.yaml), NOT a build-time Docker ARG —
  // the image itself (built once via Dockerfile.cdn) doesn't know or
  // care which environment it'll be uploaded for; that's decided here,
  // at upload time, same as CDN_ENDPOINT/CDN_BUCKET already are.
  APP_ENV = "dev",
} = process.env;

if (!CDN_BUCKET || !CDN_ACCESS_KEY || !CDN_SECRET_KEY) {
  console.error("Missing required env vars: CDN_BUCKET, CDN_ACCESS_KEY, CDN_SECRET_KEY");
  process.exit(1);
}

// forcePathStyle: true is required for MinIO (path-style URLs:
// http://minio:9000/bucket/key) — real AWS S3 also supports path-style,
// so leaving this true works for both. endpoint is omitted entirely for
// real AWS S3 (the SDK resolves the correct regional endpoint on its own).
const s3 = new S3Client({
  endpoint: CDN_ENDPOINT || undefined,
  region: CDN_REGION,
  forcePathStyle: !!CDN_ENDPOINT,
  credentials: {
    accessKeyId: CDN_ACCESS_KEY,
    secretAccessKey: CDN_SECRET_KEY,
  },
});

const distDir = path.join(__dirname, "..", "dist");

function walk(dir, base = "") {
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.join(base, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(walk(fullPath, relPath));
    } else {
      results.push({ fullPath, relPath });
    }
  }
  return results;
}

async function main() {
  if (!fs.existsSync(distDir)) {
    console.error(`No dist/ folder found at ${distDir} — run "npm run build" first.`);
    process.exit(1);
  }

  // FIX (see docs/RUNTIME_URL_FIX.md): stamp the right environment's
  // config.js onto dist/ right before uploading. dist/config.js at this
  // point is still whatever the build step copied from public/config.js
  // (the localhost placeholder) — this overwrites it with the real
  // per-environment values just before they go out to the CDN.
  const envConfigPath = path.join(__dirname, "..", "config", `config.${APP_ENV}.js`);
  const distConfigPath = path.join(distDir, "config.js");
  if (fs.existsSync(envConfigPath)) {
    fs.copyFileSync(envConfigPath, distConfigPath);
    console.log(`Stamped config/config.${APP_ENV}.js onto dist/config.js`);
  } else {
    console.warn(
      `No config/config.${APP_ENV}.js found — uploading dist/config.js as-is ` +
      `(likely still the localhost placeholder from public/config.js). ` +
      `Set APP_ENV to match one of the files in config/.`
    );
  }

  const files = walk(distDir);
  console.log(`Uploading ${files.length} files to ${CDN_BUCKET}/${APP_NAME}/${APP_VERSION}/ ...`);

  for (const { fullPath, relPath } of files) {
    const key = `${APP_NAME}/${APP_VERSION}/${relPath.split(path.sep).join("/")}`;
    const body = fs.readFileSync(fullPath);
    const contentType = mime.lookup(fullPath) || "application/octet-stream";

    await s3.send(
      new PutObjectCommand({
        Bucket: CDN_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        // remoteEntry.js MUST always be fetched fresh (short/no cache) since
        // it's the manifest telling the shell which chunk versions to load.
        // config.js MUST also always be fetched fresh — it's swapped per
        // environment right before upload (see APP_ENV above); caching it
        // risks serving a stale/wrong environment's URLs after a redeploy.
        // Hashed chunk files (e.g. main.abc123.js) are safe to cache forever
        // since their filename changes whenever their content does.
        CacheControl:
          relPath === "remoteEntry.js" || relPath === "config.js"
            ? "no-cache"
            : "public, max-age=31536000, immutable",
      })
    );
    console.log(`  ✓ ${key}`);
  }

  const publicUrl = process.env.PUBLIC_CDN_URL || `${CDN_ENDPOINT}/${CDN_BUCKET}`;
  console.log(`\nDone. Remote entry available at:\n  ${publicUrl}/${APP_NAME}/${APP_VERSION}/remoteEntry.js`);
}

main().catch((err) => {
  console.error("Upload failed:", err);
  process.exit(1);
});
