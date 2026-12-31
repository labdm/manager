/**
 * Post-build smoke check for the web bundle. Serves apps/web/dist locally
 * and verifies the shell contract: index loads, the service worker
 * precaches only first-paint assets, lazy chunks exist but are not
 * precached, and the manifest is installable. No browser needed; the
 * behavioural coverage lives in the unit tests.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const dist = resolve(process.cwd(), "apps/web/dist");
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
};

const server = createServer(async (request, response) => {
  const path = request.url === "/" ? "/index.html" : request.url;
  try {
    const body = await readFile(join(dist, path));
    response.writeHead(200, {
      "content-type": types[extname(path)] ?? "application/octet-stream",
    });
    response.end(body);
  } catch {
    response.writeHead(404).end("not found");
  }
});

await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const base = `http://127.0.0.1:${server.address().port}`;

function check(condition, message) {
  if (!condition) throw new Error(`smoke: ${message}`);
  console.log(`ok - ${message}`);
}

try {
  const index = await (await fetch(`${base}/`)).text();
  check(index.includes('id="root"'), "index.html serves the app root");
  const script = index.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  check(script, "index.html references a hashed entry chunk");
  const entry = await fetch(`${base}${script}`);
  check(entry.ok, "entry chunk is served");

  const sw = await (await fetch(`${base}/sw.js`)).text();
  check(!sw.includes("__MANAGER_"), "service worker placeholders are stamped");
  const precache = sw.match(/const ASSETS = (\[[^\]]*\]);/)?.[1] ?? "[]";
  const assets = JSON.parse(precache);
  check(assets.includes(script), "service worker precaches the entry chunk");
  check(
    assets.length <= 12,
    `precache stays first-paint only (${assets.length} assets)`,
  );
  check(
    !assets.some((asset) => asset.includes("dynamicIconImports")),
    "icon registry chunk is not precached",
  );

  const manifest = await (await fetch(`${base}/manifest.webmanifest`)).json();
  check(manifest.display === "standalone", "manifest is installable");
  const version = await (await fetch(`${base}/version.json`)).json();
  check(Boolean(version.version && version.sha), "version.json is stamped");
  console.log("smoke: all checks passed");
} finally {
  server.close();
}
