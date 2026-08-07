/**
 * Runs automatically after "npm run build" (see package.json's
 * "postbuild" script — npm runs this by convention whenever a script
 * named "build" finishes). HtmlWebpackPlugin only copies the index.html
 * template into dist/, it does NOT copy other files from public/, so
 * anything else needed at runtime has to be copied here manually.
 * Written in plain Node.js fs (not a shell "cp" command) so it works
 * identically on Windows, Mac, and Linux.
 */
const fs = require("fs");
const path = require("path");

function copyIfExists(name, note) {
  const src = path.join(__dirname, "..", "public", name);
  const dest = path.join(__dirname, "..", "dist", name);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    console.log(`Copied ${name} to dist/${note ? " — " + note : ""}`);
  } else {
    console.warn(`No public/${name} found — skipping copy.`);
  }
}

// CORS rules for Cloudflare Pages.
copyIfExists("_headers", "for Cloudflare Pages CORS");

// FIX (see docs/RUNTIME_URL_FIX.md): runtime config placeholder. This is
// the PLACEHOLDER only (points at localhost) — deploy scripts overwrite
// dist/config.js with the correct config/config.<env>.js AFTER this
// build step runs, right before upload. Copying it here just guarantees
// a fresh `npm run build` always produces a working dist/ on its own,
// even before any deploy script has run.
copyIfExists("config.js", "runtime config placeholder (deploy scripts overwrite this per environment)");
