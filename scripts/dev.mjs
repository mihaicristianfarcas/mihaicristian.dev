import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, watch } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const distDir = resolve(root, "dist");
const port = Number(process.env.PORT || 4321);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
};

const RELOAD_SNIPPET = `<script>(()=>{const e=new EventSource("/__reload");e.onmessage=()=>location.reload();})();</script>`;

const clients = new Set();

function rebuild() {
  try {
    execFileSync(process.execPath, [resolve(root, "scripts/build.mjs")], {
      stdio: "inherit",
    });
    for (const res of clients) {
      res.write("data: reload\n\n");
    }
  } catch (err) {
    console.error("build failed:", err.message);
  }
}

rebuild();

let timer = null;
const trigger = () => {
  clearTimeout(timer);
  timer = setTimeout(rebuild, 80);
};

for (const dir of ["src", "public"]) {
  watch(resolve(root, dir), { recursive: true }, trigger);
}
watch(resolve(root, "scripts/build.mjs"), trigger);

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", `http://localhost:${port}`);

  if (url.pathname === "/__reload") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(": connected\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  let filePath = join(distDir, decodeURIComponent(url.pathname));
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, "index.html");
  }

  let status = 200;
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    status = 404;
    filePath = join(distDir, "404.html");
  }

  const ext = extname(filePath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";

  if (ext === ".html") {
    const html = readFileSync(filePath, "utf8").replace(
      "</body>",
      `${RELOAD_SNIPPET}</body>`,
    );
    res.writeHead(status, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    });
    res.end(html);
    return;
  }

  res.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
  });
  res.end(readFileSync(filePath));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`dev server live at http://localhost:${port} (auto-reload on)`);
});
