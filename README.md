# mihaicristian.dev

Minimal, single-round-trip personal site at [mihaicristian.dev](https://mihaicristian.dev).
Plain HTML and CSS, zero client JavaScript, zero external fonts, deployed on Cloudflare Workers.

## Commands

- `bun run dev` — preview `src/` locally on `http://localhost:4321`
- `bun run build` — build `dist/` (inlined CSS, `/writing/` posts, `sitemap.xml`, `rss.xml`)
- `bun run test` — run Cloudflare Worker redirect and header tests
- `bun run deploy` — build and deploy via Wrangler

## Writing a post

Drop a `.md` file into `src/writing/` with `title`, `description`, and `date` (`YYYY-MM-DD`) frontmatter (plus optional `draft: true`). Running `bun run build` generates `/writing/<slug>/` and updates `/writing/`, `sitemap.xml`, and `rss.xml`.
