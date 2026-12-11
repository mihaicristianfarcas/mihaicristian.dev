import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const srcDir = resolve(root, "src");
const pubDir = resolve(root, "public");
const distDir = resolve(root, "dist");

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s*\n\s*/g, "")
    .replace(/\s*([{}:;,])\s*/g, "$1")
    .replace(/;}/g, "}")
    .replace(/\band\(/g, "and (")
    .replace(/\bnot\(/g, "not (")
    .replace(/content:"> "/g, 'content:"> "')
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

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

cpSync(pubDir, distDir, {
  recursive: true,
  filter: (src) => !src.endsWith(".DS_Store"),
});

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
