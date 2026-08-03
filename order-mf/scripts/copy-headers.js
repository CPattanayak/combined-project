/**
 * Runs automatically after "npm run build" (see package.json's
 * "postbuild" script — npm runs this by convention whenever a script
 * named "build" finishes). Copies public/_headers into dist/_headers so
 * Cloudflare Pages picks up the CORS rules — HtmlWebpackPlugin only
 * copies the index.html template into dist/, it does NOT copy other
 * files from public/, so this step is required. Written in plain
 * Node.js fs (not a shell "cp" command) so it works identically on
 * Windows, Mac, and Linux.
 */
const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "..", "public", "_headers");
const dest = path.join(__dirname, "..", "dist", "_headers");

if (fs.existsSync(src)) {
  fs.copyFileSync(src, dest);
  console.log("Copied _headers to dist/ for Cloudflare Pages CORS.");
} else {
  console.warn("No public/_headers found — skipping copy.");
}
