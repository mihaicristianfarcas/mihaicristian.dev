import { SCROLL_RESTORE_HASH } from "./scroll-restore.js";

const PROJECT_REDIRECTS = new Map([
  ["/projects/helio", "https://helio.mihaicristian.dev/"],
  ["/projects/pingpong", "https://helio.mihaicristian.dev/"],
  ["/projects/asides", "https://asides.mihaicristian.dev/"],
  ["/projects/atlas", "https://atlas-ai.ro/"],
  ["/projects/supernova", "https://supernova.mihaicristian.dev/"],
  ["/projects/bebites", "https://bebites.mihaicristian.dev/"],
  [
    "/projects/pq-boringtun",
    "https://github.com/mihaicristianfarcas/pq-boringtun/tree/pq-mtu-and-static-mlkem-auth",
  ],
  ["/projects/blueplan", "https://blueplan.vercel.app/"],
  ["/projects/tahara", "https://tahara-kappa.vercel.app/"],
]);

const STATIC_EXT = /\.(?:svg|ico|png|jpe?g|webp|pdf|xml|txt)$/i;
const IMMUTABLE_EXT = /\.woff2$/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }

    const normalized =
      url.pathname.length > 1 && url.pathname.endsWith("/")
        ? url.pathname.slice(0, -1)
        : url.pathname;

    if (normalized === "/experience") {
      return Response.redirect(`https://${url.host}/`, 301);
    }

    if (PROJECT_REDIRECTS.has(normalized)) {
      return Response.redirect(PROJECT_REDIRECTS.get(normalized), 301);
    }

    if (normalized === "/projects" || normalized.startsWith("/projects/")) {
      return Response.redirect(`https://${url.host}/#work`, 301);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);

    headers.set(
      "Content-Security-Policy",
      `default-src 'none'; script-src 'self' '${SCROLL_RESTORE_HASH}'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; require-trusted-types-for 'script'`,
    );
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set("X-Frame-Options", "DENY");
    headers.set("Permissions-Policy", "interest-cohort=()");
    if (url.protocol === "https:") {
      headers.set(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains; preload",
      );
    }

    if (assetResponse.status === 200) {
      if (IMMUTABLE_EXT.test(url.pathname)) {
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
      } else if (STATIC_EXT.test(url.pathname)) {
        headers.set(
          "Cache-Control",
          "public, max-age=604800, stale-while-revalidate=86400",
        );
      } else {
        headers.set(
          "Cache-Control",
          "public, max-age=300, stale-while-revalidate=86400",
        );
      }
    }

    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
