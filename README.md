# mihaicristian.dev

Minimal, single-round-trip personal site at [mihaicristian.dev](https://mihaicristian.dev).
Plain HTML and CSS, zero client JavaScript, zero external fonts, deployed on Cloudflare Workers.

## Commands

- `bun run dev` — preview `src/` locally on `http://localhost:4321`
- `bun run build` — build `dist/` with minified, inlined CSS and validated JSON-LD
- `bun run test` — run Cloudflare Worker redirect and header tests
- `bun run deploy` — build and deploy via Wrangler
