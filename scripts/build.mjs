import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

const SITE_URL = "https://mihaicristian.dev";
const SITE_NAME = "Mihai-Cristian Farcaș";
const X_HANDLE = "@mihaicristianf";

const root = resolve(import.meta.dirname, "..");
const srcDir = resolve(root, "src");
const writingDir = resolve(srcDir, "writing");
const pubDir = resolve(root, "public");
const distDir = resolve(root, "dist");

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeXml(str) {
  return escapeHtml(str).replace(/'/g, "&apos;");
}

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s*\n\s*/g, "")
    .replace(/\s*([{}:;,])\s*/g, "$1")
    .replace(/;}/g, "}")
    .replace(/\band\(/g, "and (")
    .replace(/\bnot\(/g, "not (")
    .trim();
}

function minifyJsonLd(html) {
  return html.replace(
    /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g,
    (_, open, json, close) => {
      const parsed = JSON.parse(json);
      return `${open}${JSON.stringify(parsed).replace(/</g, "\\u003c")}${close}`;
    },
  );
}

function stripQuotes(val) {
  const s = val.trim();
  if (
    (s.startsWith("'") && s.endsWith("'")) ||
    (s.startsWith('"') && s.endsWith('"'))
  ) {
    return s.slice(1, -1).replace(/''/g, "'").replace(/\\"/g, '"');
  }
  return s;
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) throw new Error("Missing YAML frontmatter");
  const [, fmBlock, body] = match;
  const data = {};
  const lines = fmBlock.split(/\r?\n/);
  let currentKey = null;

  for (const line of lines) {
    const keyMatch = line.match(/^([A-Za-z0-9_-]+):(.*)$/);
    if (keyMatch) {
      currentKey = keyMatch[1];
      data[currentKey] = keyMatch[2].trim();
    } else if (currentKey && /^\s+/.test(line)) {
      data[currentKey] = data[currentKey]
        ? `${data[currentKey]} ${line.trim()}`
        : line.trim();
    }
  }

  for (const k of Object.keys(data)) {
    data[k] = stripQuotes(data[k]);
  }
  return { data, body: body.trim() };
}

function renderInline(text) {
  const codeSpans = [];
  let out = escapeHtml(text).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSpans.push(`<code>${code}</code>`) - 1;
    return `\x00CODE${idx}\x00`;
  });

  // Links with balanced parentheses support (e.g. Wikipedia URLs)
  let result = "";
  let i = 0;
  while (i < out.length) {
    if (out[i] === "[") {
      const closeBracket = out.indexOf("]", i + 1);
      if (closeBracket !== -1 && out[closeBracket + 1] === "(") {
        let depth = 1;
        let j = closeBracket + 2;
        while (j < out.length && depth > 0) {
          if (out[j] === "(") depth++;
          else if (out[j] === ")") depth--;
          j++;
        }
        if (depth === 0) {
          const label = out.slice(i + 1, closeBracket);
          const url = out.slice(closeBracket + 2, j - 1);
          const external = /^https?:\/\//.test(url);
          const attrs = external
            ? ` href="${url}" target="_blank" rel="noopener noreferrer"`
            : ` href="${url}"`;
          result += `<a${attrs}>${label}</a>`;
          i = j;
          continue;
        }
      }
    }
    result += out[i++];
  }

  out = result
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/(^|[\s(>])_([^_]+)_(?=[\s).,!?;:<]|$)/g, "$1<em>$2</em>")
    .replace(/\x00CODE(\d+)\x00/g, (_, idx) => codeSpans[Number(idx)]);

  return out;
}

function renderMarkdown(md) {
  const lines = md.split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    if (/^###\s+/.test(line)) {
      blocks.push(`<h3>${renderInline(line.replace(/^###\s+/, ""))}</h3>`);
      i++;
      continue;
    }

    if (/^##\s+/.test(line)) {
      blocks.push(`<h2>${renderInline(line.replace(/^##\s+/, ""))}</h2>`);
      i++;
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      blocks.push("<hr />");
      i++;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(`<blockquote>${renderMarkdown(quoteLines.join("\n"))}</blockquote>`);
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length) {
        if (/^\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\d+\.\s+/, "").trim());
          i++;
        } else if (lines[i].trim() && !/^(##|###|>|---)/.test(lines[i])) {
          items[items.length - 1] += ` ${lines[i].trim()}`;
          i++;
        } else if (!lines[i].trim() && /^\d+\.\s+/.test(lines[i + 1] ?? "")) {
          i++;
        } else {
          break;
        }
      }
      blocks.push(
        `<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ol>`,
      );
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length) {
        if (/^[-*]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^[-*]\s+/, "").trim());
          i++;
        } else if (lines[i].trim() && !/^(##|###|>|---)/.test(lines[i])) {
          items[items.length - 1] += ` ${lines[i].trim()}`;
          i++;
        } else if (!lines[i].trim() && /^[-*]\s+/.test(lines[i + 1] ?? "")) {
          i++;
        } else {
          break;
        }
      }
      blocks.push(
        `<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`,
      );
      continue;
    }

    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(##|###|>|\d+\.\s+|[-*]\s+|---+$)/.test(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(`<p>${renderInline(paraLines.join(" "))}</p>`);
  }

  return blocks.join("\n");
}

function formatDateShort(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  return date
    .toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    })
    .toLowerCase();
}

function formatMonthDay(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  return date
    .toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    })
    .toLowerCase();
}

function formatRssDate(iso) {
  return new Date(`${iso}T00:00:00Z`).toUTCString();
}

function renderShell({
  title,
  description,
  canonical,
  css,
  ogType = "website",
  publishedIso,
  schema,
  body,
}) {
  const jsonLd = JSON.stringify(schema).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#fdfdfc" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#111111" media="(prefers-color-scheme: dark)" />
    <link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="author" content="${SITE_NAME}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <link rel="canonical" href="${canonical}" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="icon" href="/favicon.ico" sizes="32x32" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="alternate" type="application/rss+xml" title="${SITE_NAME}" href="${SITE_URL}/rss.xml" />
    <meta property="og:type" content="${ogType}" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:image" content="${SITE_URL}/og.png" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(title)}" />${
      publishedIso
        ? `\n    <meta property="article:published_time" content="${publishedIso}T00:00:00Z" />\n    <meta property="article:author" content="${SITE_URL}/" />`
        : ""
    }
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="${X_HANDLE}" />
    <meta name="twitter:creator" content="${X_HANDLE}" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${SITE_URL}/og.png" />
    <meta name="twitter:image:alt" content="${escapeHtml(title)}" />
    <script type="application/ld+json">${jsonLd}</script>
    <style>${css}</style>
  </head>
  <body>
    <main>${body}</main>
  </body>
</html>
`;
}

// 1. Clean & copy public/
rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });
cpSync(pubDir, distDir, {
  recursive: true,
  filter: (src) => !src.endsWith(".DS_Store"),
});

// 2. Build root HTML pages (index + 404)
const css = minifyCss(readFileSync(resolve(srcDir, "style.css"), "utf8"));

for (const page of ["index.html", "404.html"]) {
  let html = readFileSync(resolve(srcDir, page), "utf8");
  html = html.replace(
    /<link rel="stylesheet" href="\.\/style\.css" \/>/,
    `<style>${css}</style>`,
  );
  html = minifyJsonLd(html);
  const outPath = resolve(distDir, page);
  writeFileSync(outPath, html, "utf8");
  const kb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(2);
  console.log(`built dist/${page} (${kb} KB, CSS inlined)`);
}

// 3. Load and sort writing posts
const posts = existsSync(writingDir)
  ? readdirSync(writingDir)
      .filter((f) => f.endsWith(".md"))
      .map((file) => {
        const slug = file.replace(/\.md$/, "");
        const raw = readFileSync(resolve(writingDir, file), "utf8");
        const { data, body } = parseFrontmatter(raw);
        if (data.draft === "true") return null;
        const words = body.split(/\s+/).filter(Boolean).length;
        const readMins = Math.max(1, Math.round(words / 220));
        return {
          slug,
          title: data.title,
          description: data.description,
          date: data.date,
          readMins,
          html: renderMarkdown(body),
          url: `${SITE_URL}/writing/${slug}/`,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.date.localeCompare(a.date))
  : [];

function renderTopbar(active = "") {
  return `<header class="topbar">
        <a class="topbar-home" href="/">mihai-cristian farcaș</a>
        <nav class="topnav" aria-label="links">
          <a href="/writing/"${active === "writing" ? ' aria-current="page"' : ""}>writing</a>
          <a href="https://x.com/mihaicristianf" target="_blank" rel="noopener noreferrer me">x</a>
          <a href="https://github.com/mihaicristianfarcas" target="_blank" rel="noopener noreferrer me">github</a>
          <a href="https://www.linkedin.com/in/mihai-cristian-farca%C8%99-6660542a6/" target="_blank" rel="noopener noreferrer me">linkedin</a>
          <a href="mailto:mihaicristianfarcas@gmail.com">email</a>
        </nav>
      </header>`;
}

// 4. Build /writing/ index (grouped by year, matching homepage left/right split)
const writingIndexDir = resolve(distDir, "writing");
mkdirSync(writingIndexDir, { recursive: true });

const byYear = [];
for (const post of posts) {
  const year = post.date.slice(0, 4);
  let group = byYear.find((g) => g.year === year);
  if (!group) {
    group = { year, posts: [] };
    byYear.push(group);
  }
  group.posts.push(post);
}

const writingIndexHtml = renderShell({
  title: `Writing — ${SITE_NAME}`,
  description: `Notes and essays on software, learning, and life by ${SITE_NAME}.`,
  canonical: `${SITE_URL}/writing/`,
  css,
  schema: {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${SITE_URL}/writing/#webpage`,
        url: `${SITE_URL}/writing/`,
        name: `Writing — ${SITE_NAME}`,
        description: `Notes and essays on software, learning, and life by ${SITE_NAME}.`,
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: "Writing", item: `${SITE_URL}/writing/` },
          ],
        },
      },
    ],
  },
  body: `
      ${renderTopbar("writing")}
      <h1 class="sr-only">writing</h1>
      ${byYear
        .map(
          ({ year, posts: yearPosts }) => `
      <section class="row" aria-labelledby="y-${year}">
        <h2 id="y-${year}" class="year">${year}</h2>
        <div class="row-body">
          <ul class="writing-list">
            ${yearPosts
              .map(
                (p) =>
                  `<li><a href="/writing/${p.slug}/">${escapeHtml(p.title.toLowerCase())}</a><time datetime="${p.date}">${formatMonthDay(p.date)}</time></li>`,
              )
              .join("\n            ")}
          </ul>
        </div>
      </section>`,
        )
        .join("\n")}
      <footer class="row">
        <span aria-hidden="true"></span>
        <p class="row-body"><a href="/rss.xml">rss</a></p>
      </footer>
    `,
});
writeFileSync(resolve(writingIndexDir, "index.html"), writingIndexHtml, "utf8");
console.log(
  `built dist/writing/index.html (${posts.length} posts, ${(Buffer.byteLength(writingIndexHtml, "utf8") / 1024).toFixed(2)} KB)`,
);

// 5. Build each /writing/<slug>/ page
for (let idx = 0; idx < posts.length; idx++) {
  const post = posts[idx];
  const newer = posts[idx - 1];
  const older = posts[idx + 1];
  const postDir = resolve(writingIndexDir, post.slug);
  mkdirSync(postDir, { recursive: true });

  const postHtml = renderShell({
    title: `${post.title} — ${SITE_NAME}`,
    description: post.description,
    canonical: post.url,
    css,
    ogType: "article",
    publishedIso: post.date,
    schema: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "BlogPosting",
          "@id": `${post.url}#article`,
          headline: post.title,
          description: post.description,
          datePublished: `${post.date}T00:00:00Z`,
          inLanguage: "en",
          url: post.url,
          mainEntityOfPage: post.url,
          image: `${SITE_URL}/og.png`,
          author: {
            "@type": "Person",
            "@id": `${SITE_URL}/#person`,
            name: SITE_NAME,
            url: `${SITE_URL}/`,
          },
          publisher: {
            "@type": "Person",
            "@id": `${SITE_URL}/#person`,
            name: SITE_NAME,
            url: `${SITE_URL}/`,
          },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: "Writing", item: `${SITE_URL}/writing/` },
            { "@type": "ListItem", position: 3, name: post.title, item: post.url },
          ],
        },
      ],
    },
    body: `
      ${renderTopbar()}
      <article class="post row">
        <aside class="post-rail" aria-label="article info">
          <time class="post-meta" datetime="${post.date}">${formatDateShort(post.date)}</time>
          <div class="progress" aria-hidden="true"><span class="progress-fill"></span></div>
          <a class="rail-back" href="/writing/">‹ writing</a>
        </aside>
        <div class="row-body">
          <h1>${escapeHtml(post.title)}<span class="read-time">, ${post.readMins} min read</span></h1>
          <div class="prose">
            ${post.html}
          </div>
          <nav class="post-nav" aria-label="more posts">
            <span>${older ? `<a href="/writing/${older.slug}/">‹ ${escapeHtml(older.title.toLowerCase())}</a>` : ""}</span>
            <span>${newer ? `<a href="/writing/${newer.slug}/">${escapeHtml(newer.title.toLowerCase())} ›</a>` : ""}</span>
          </nav>
        </div>
      </article>
      <script>(()=>{const f=document.querySelector(".progress-fill"),p=f&&f.parentElement;if(!f||!p)return;const c=()=>{const m=document.documentElement.scrollHeight-innerHeight;p.hidden=m<=24;if(!CSS.supports("animation-timeline","scroll()")&&m>24)f.style.transform="scaleX("+Math.min(1,Math.max(0,scrollY/m))+")"};c();addEventListener("scroll",c,{passive:true});addEventListener("resize",c,{passive:true});})();</script>
    `,
  });

  writeFileSync(resolve(postDir, "index.html"), postHtml, "utf8");
}

// 6. Generate dist/sitemap.xml
const latestDate = posts[0]?.date ?? "2026-12-11";
const sitemapEntries = [
  { loc: `${SITE_URL}/`, lastmod: "2026-12-11", priority: "1.0" },
  { loc: `${SITE_URL}/writing/`, lastmod: latestDate, priority: "0.8" },
  ...posts.map((p) => ({ loc: p.url, lastmod: p.date, priority: "0.7" })),
];
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries
  .map(
    (e) =>
      `  <url>\n    <loc>${e.loc}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n    <priority>${e.priority}</priority>\n  </url>`,
  )
  .join("\n")}
</urlset>
`;
writeFileSync(resolve(distDir, "sitemap.xml"), sitemapXml, "utf8");

// 7. Generate dist/rss.xml
const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE_NAME)}</title>
    <link>${SITE_URL}/</link>
    <description>${escapeXml(`Notes on software, learning, and life by ${SITE_NAME}.`)}</description>
    <language>en-us</language>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
${posts
  .map(
    (p) => `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${p.url}</link>
      <guid isPermaLink="true">${p.url}</guid>
      <pubDate>${formatRssDate(p.date)}</pubDate>
      <description>${escapeXml(p.description)}</description>
    </item>`,
  )
  .join("\n")}
  </channel>
</rss>
`;
writeFileSync(resolve(distDir, "rss.xml"), rssXml, "utf8");
console.log(`built dist/sitemap.xml (${sitemapEntries.length} URLs) and dist/rss.xml`);
