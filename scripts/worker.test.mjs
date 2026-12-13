import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import worker from "../worker/index.js";
import { SCROLL_RESTORE_HASH, SCROLL_RESTORE_JS } from "../worker/scroll-restore.js";

const env = (status = 200, contentType = "text/html; charset=utf-8") => ({
  ASSETS: {
    fetch: async () =>
      new Response("ok", {
        status,
        headers: { "Content-Type": contentType },
      }),
  },
});

test("www redirects to apex preserving path and query", async () => {
  const res = await worker.fetch(
    new Request("https://www.mihaicristian.dev/?ref=hn"),
    env(),
  );
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "https://mihaicristian.dev/?ref=hn");
});

test("legacy project paths 301 redirect to live destinations", async () => {
  for (const [path, expected] of [
    ["/projects/helio", "https://helio.mihaicristian.dev/"],
    ["/projects/helio/", "https://helio.mihaicristian.dev/"],
    ["/projects/asides/", "https://asides.mihaicristian.dev/"],
    ["/projects/atlas", "https://atlas-ai.ro/"],
    ["/projects/supernova/", "https://supernova.mihaicristian.dev/"],
    ["/projects/bebites/", "https://bebites.mihaicristian.dev/"],
    [
      "/projects/pq-boringtun/",
      "https://github.com/mihaicristianfarcas/pq-boringtun/tree/pq-mtu-and-static-mlkem-auth",
    ],
    ["/projects/blueplan/", "https://blueplan.vercel.app/"],
    ["/projects/tahara/", "https://tahara-kappa.vercel.app/"],
    ["/projects", "https://mihaicristian.dev/#work"],
    ["/projects/unknown-old/", "https://mihaicristian.dev/#work"],
  ]) {
    const res = await worker.fetch(
      new Request(`https://mihaicristian.dev${path}`),
      env(),
    );
    assert.equal(res.status, 301, path);
    assert.equal(res.headers.get("Location"), expected, path);
  }
});

test("legacy experience path redirects to homepage while writing serves directly", async () => {
  for (const path of ["/experience", "/experience/"]) {
    const res = await worker.fetch(
      new Request(`https://mihaicristian.dev${path}`),
      env(),
    );
    assert.equal(res.status, 301, path);
    assert.equal(res.headers.get("Location"), "https://mihaicristian.dev/", path);
  }

  for (const path of ["/writing/", "/writing/be-curious/"]) {
    const res = await worker.fetch(
      new Request(`https://mihaicristian.dev${path}`),
      env(),
    );
    assert.equal(res.status, 200, path);
  }
});

test("homepage serves fast cache policy and security headers", async () => {
  const res = await worker.fetch(new Request("https://mihaicristian.dev/"), env());
  assert.equal(res.status, 200);
  assert.equal(
    res.headers.get("Cache-Control"),
    "public, max-age=300, stale-while-revalidate=86400",
  );
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("X-Frame-Options"), "DENY");
  assert.equal(res.headers.get("Cross-Origin-Opener-Policy"), "same-origin");
  assert.equal(res.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.match(res.headers.get("Content-Security-Policy") ?? "", /script-src 'self'/);
  assert.match(
    res.headers.get("Strict-Transport-Security") ?? "",
    /max-age=31536000; includeSubDomains; preload/,
  );
});

test("static assets get longer cache lifetime and fonts are immutable", async () => {
  const icon = await worker.fetch(
    new Request("https://mihaicristian.dev/apple-touch-icon.png"),
    env(200, "image/png"),
  );
  assert.equal(icon.status, 200);
  assert.equal(
    icon.headers.get("Cache-Control"),
    "public, max-age=604800, stale-while-revalidate=86400",
  );

  const font = await worker.fetch(
    new Request("https://mihaicristian.dev/fonts/inter.woff2"),
    env(200, "font/woff2"),
  );
  assert.equal(font.status, 200);
  assert.equal(
    font.headers.get("Cache-Control"),
    "public, max-age=31536000, immutable",
  );
});

test("404 responses keep status and avoid long caching", async () => {
  const res = await worker.fetch(
    new Request("https://mihaicristian.dev/missing"),
    env(404),
  );
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("Cache-Control"), null);
});

// the page's one inline script, which puts the scroll back on reload, runs only if the CSP names its hash
test("the CSP lets the inline scroll-restore script run, by its current hash", async () => {
  const hash = `sha256-${createHash("sha256").update(SCROLL_RESTORE_JS).digest("base64")}`;
  assert.equal(SCROLL_RESTORE_HASH, hash, `worker/scroll-restore.js: set SCROLL_RESTORE_HASH to "${hash}"`);
  const res = await worker.fetch(new Request("https://mihaicristian.dev/"), env());
  assert.match(res.headers.get("Content-Security-Policy") ?? "", new RegExp(`script-src 'self' '${hash.replace(/[+/=]/g, "\\$&")}'`));
});
