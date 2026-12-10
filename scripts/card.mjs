/* Makes the site's card, src/assets/og.png: the picture a link to a page
   without one of its own shows where it's shared (see
   src/assets/projects/README.md). My name and what I do on the left, in a
   clearing of paper that curves round them, as the page's field curves
   round its text, and the field's characters filling the rest, with my
   projects in them. Headless, at 2×, so it's 2400×1260, and the build makes
   the 1200×630 JPEG from it.

   The name, the colors and the field come from the site itself
   (src/data/site.ts, the tokens in src/styles/global.css, and the
   characters and words in src/scripts/field.js), so if what I do changes,
   run it again:

     node scripts/card.mjs            the card that's there now
     node scripts/card.mjs 7          another draw of it
     node scripts/card.mjs 7 out.png  somewhere else, to compare

   The seed decides where every character and word goes, and the same seed
   always draws the same card. Needs Playwright and its Chromium. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/* Playwright isn't one of the site's dependencies: it's whatever this
   machine has, as for record.mjs. A copy the project can see is imported;
   a global one, found through NODE_PATH, only require() finds. */
const { chromium } = await import("playwright").catch(() =>
	createRequire(import.meta.url)("playwright"),
);

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const find = (text, pattern, what) => {
	const match = text.match(pattern);
	if (!match) throw new Error(`Couldn't find ${what}.`);
	return match[1];
};

/* The card that's there now is seed 23. */
const SEED = 23;
const seed = Number(process.argv[2] ?? SEED);
const out = resolve(process.argv[3] ?? join(root, "src/assets/og.png"));

const siteData = read("src/data/site.ts");
const name = find(siteData, /name: "([^"]+)"/, "my name in site.ts");
const job = find(siteData, /jobTitle: "([^"]+)"/, "what I do in site.ts");
const domain = new URL(find(siteData, /url: "([^"]+)"/, "the site's url in site.ts")).host;

/* The light theme's tokens, the first in global.css: a card has no theme. */
const css = read("src/styles/global.css");
const token = (name) => find(css, new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`), `--${name}`);
const colors = {
	paper: token("paper"),
	ink: token("ink"),
	muted: token("muted"),
	glow: token("field-glow"),
};

/* The field's characters and words, less its Latin line, which reads as
   a quote: the card has none of Seneca's. */
const field = read("src/scripts/field.js");
const literal = (pattern, what) => new Function(`return ${find(field, pattern, what)}`)();
const GLYPHS = literal(/const GLYPHS = ("(?:[^"\\]|\\.)*");/, "GLYPHS in field.js");
const FIELD_WORDS = literal(/const WORD_LIST = (\[[\s\S]*?\]);/, "WORD_LIST in field.js").filter(
	(word) => word !== "nec aegroto nec valeo",
);

/* My projects, from src/content/projects: the homepage's always, by name,
   then the others and what they're all made of, drawn from. Change these
   when the projects do. */
const MINE = ["atlas", "asides", "helio", "supernova", "bebites", "pq-boringtun"];
const PROJECT_WORDS = [
	"adso", "vibe", "ukiyo", "tahara", "lamacos", "blueplan", "esoftplus", "dwg takeoff",
	"wireguard", "post-quantum", "ml-kem-768", "x25519", "handshake", "gpui", "whisper.cpp",
	"metal", "swiftui", "three.js", "shaders", "quic", "ebpf", "neovim", "ripgrep",
	"crossterm", "qdrant", "nvenc", "hdr", "120 fps", "live wallpapers", "citations",
];

/* How it's drawn, in the card's own pixels (1200×630). */
const options = {
	seed,
	/* The characters: big enough to read as letters in a feed, where the
	   card is shown about half size. */
	size: 15,
	row: 19,
	/* The clearing: a half ellipse round the name, squared off a little
	   (power), its edge wobbling, the field coming in over its outer tenth
	   (ease), and fading out to paper left of its middle (fade). */
	cx: 450,
	cy: 315,
	rx: 375,
	ry: 330,
	power: 2.6,
	ease: 0.9,
	wobble: 0.05,
	fade: 30,
	/* Gaps: thinner in patches, so it isn't a block of type. */
	holes: 0.55,
	holeSize: 70,
	/* Light, from the paper to the glow: low everywhere, more in soft
	   patches, a little more per character, and nearly all for a word. */
	low: 0.18,
	patch: 0.3,
	patchSize: 110,
	spread: 0.15,
	word: 0.95,
	/* Words: as many of PROJECT_WORDS and of the field's own, after MINE.
	   Each needs room, so fewer may fit. */
	projectWords: 16,
	otherWords: 5,
};

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const geist = join(root, "node_modules/@fontsource-variable/geist/files");
const mono = join(root, "node_modules/@fontsource/geist-mono/files/geist-mono-latin-400-normal.woff2");

/* The text sits where the first card had it. Geist for the words, as on the
   site; Geist Mono for the field, which is SF Mono on the site, a font only
   a Mac has. */
const html = `<!doctype html><meta charset="utf-8"><style>
	@font-face { font-family: Geist; src: url("file://${geist}/geist-latin-wght-normal.woff2") format("woff2"); font-weight: 100 900; }
	@font-face { font-family: Geist; src: url("file://${geist}/geist-latin-ext-wght-normal.woff2") format("woff2"); font-weight: 100 900; unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
	@font-face { font-family: "Geist Mono"; src: url("file://${mono}") format("woff2"); }
	html, body { margin: 0; }
	#card { position: relative; width: 1200px; height: 630px; background: ${colors.paper}; overflow: hidden; font-family: Geist; color: ${colors.ink}; }
	canvas { position: absolute; inset: 0; width: 1200px; height: 630px; }
	.t { position: absolute; left: 87.5px; white-space: nowrap; line-height: 1; }
	.name { top: 257px; font-size: 61px; font-weight: 600; letter-spacing: -0.02em; }
	.role { top: 339px; font-size: 35px; letter-spacing: -0.01em; }
	.domain { top: 530.5px; font-size: 24px; color: ${colors.muted}; }
</style>
<div id="card">
	<canvas width="2400" height="1260"></canvas>
	<div class="t name">${escape(name)}</div>
	<div class="t role">${escape(job)}.</div>
	<div class="t domain">${escape(domain)}</div>
</div>`;

/* Drawn in the page, where the font can be measured. Every choice comes
   from rand(), in the same order each time, so a seed is one card. */
function draw(o, GLYPHS, FIELD_WORDS, MINE, PROJECT_WORDS, paper, glow) {
	let s = o.seed >>> 0;
	const rand = () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};

	const canvas = document.querySelector("canvas");
	const ctx = canvas.getContext("2d");
	ctx.scale(2, 2);
	ctx.font = `${o.size}px "Geist Mono"`;
	ctx.textBaseline = "middle";
	const cw = ctx.measureText("M").width;
	/* Whole rows only, spread to the card's height, so none is cut. */
	const rows = Math.floor(630 / o.row);
	const ch = 630 / rows;
	const cols = Math.ceil(1200 / cw);

	/* Smooth noise for the patches: a random value every `cell` px,
	   blended between. */
	const lattice = new Map();
	const at = (i, j, salt) => {
		const key = `${i},${j},${salt}`;
		if (!lattice.has(key)) lattice.set(key, rand());
		return lattice.get(key);
	};
	const smooth = (t) => t * t * (3 - 2 * t);
	const noise = (x, y, cell, salt) => {
		const gx = x / cell;
		const gy = y / cell;
		const i = Math.floor(gx);
		const j = Math.floor(gy);
		const u = smooth(gx - i);
		const v = smooth(gy - j);
		const a = at(i, j, salt);
		const b = at(i + 1, j, salt);
		const c = at(i, j + 1, salt);
		const d = at(i + 1, j + 1, salt);
		return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
	};
	const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : smooth(t));

	/* How likely a cell is to hold a character: nothing in the clearing,
	   rising to whole over its edge, as the page's field does, and thinner
	   in patches. */
	const density = (x, y) => {
		const dx = Math.max(0, x - o.cx) / o.rx;
		const dy = Math.abs(y - o.cy) / o.ry;
		const angle = Math.atan2(y - o.cy, Math.max(1, x - o.cx));
		const wobble = 1 + o.wobble * (noise(angle * 60, 0, 40, 1) - 0.5) * 2;
		const out = (dx ** o.power + dy ** o.power) ** (1 / o.power) / wobble;
		const edge = ease((out - o.ease) / (1 - o.ease));
		const left = ease((x - (o.cx - o.fade)) / o.fade);
		const thin = 1 - o.holes * ease((noise(x, y, o.holeSize, 2) - 0.45) / 0.3);
		return edge * left * thin;
	};
	const glyph = new Array(cols * rows).fill(null);
	const shade = new Float32Array(cols * rows);
	const dense = new Float32Array(cols * rows);
	for (let k = 0; k < rows; k++)
		for (let c = 0; c < cols; c++) {
			const x = (c + 0.5) * cw;
			const y = (k + 0.5) * ch;
			const d = density(x, y);
			dense[k * cols + c] = d;
			if (rand() >= d) continue;
			glyph[k * cols + c] = GLYPHS[Math.floor(rand() * GLYPHS.length)];
			shade[k * cols + c] = o.low + o.patch * noise(x, y, o.patchSize, 3) + rand() * o.spread;
		}

	/* The words, each with a space either side, only where the floor is
	   whole, as on the page, and a row and a cell clear of each other. */
	const taken = new Uint8Array(cols * rows);
	const shuffle = (list) => [...list].sort(() => rand() - 0.5);
	const others = shuffle(FIELD_WORDS.filter((w) => !MINE.includes(w))).slice(0, o.otherWords);
	const words = [...MINE, ...shuffle([...shuffle(PROJECT_WORDS).slice(0, o.projectWords), ...others])];
	const placed = [];
	for (const word of words) {
		const text = ` ${word} `;
		for (let tries = 0; tries < 500; tries++) {
			const k = 1 + Math.floor(rand() * (rows - 2));
			const c = Math.floor(rand() * (cols - text.length));
			let ok = true;
			for (let dk = -1; dk <= 1 && ok; dk++)
				for (let i = -1; i <= text.length && ok; i++) {
					const kk = k + dk;
					const cc = c + i;
					if (kk < 0 || kk >= rows || cc < 0 || cc >= cols) ok = false;
					else if (taken[kk * cols + cc]) ok = false;
					else if (dk === 0 && i >= 0 && i < text.length && dense[kk * cols + cc] < 0.9) ok = false;
				}
			if (!ok) continue;
			for (let i = 0; i < text.length; i++) {
				const j = k * cols + c + i;
				glyph[j] = text[i] === " " ? null : text[i];
				shade[j] = o.word;
			}
			for (let dk = -1; dk <= 1; dk++)
				for (let i = -1; i <= text.length; i++) taken[(k + dk) * cols + c + i] = 1;
			placed.push(word);
			break;
		}
	}

	/* Each character in its shade, from the paper to the glow. */
	const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
	const from = rgb(paper);
	const to = rgb(glow);
	for (let k = 0; k < rows; k++)
		for (let c = 0; c < cols; c++) {
			const g = glyph[k * cols + c];
			if (!g) continue;
			const t = Math.min(1, shade[k * cols + c]);
			const m = from.map((v, i) => Math.round(v + (to[i] - v) * t));
			ctx.fillStyle = `rgb(${m.join(",")})`;
			ctx.fillText(g, c * cw, k * ch + ch / 2);
		}
	return placed;
}

const dir = mkdtempSync(join(tmpdir(), "card-"));
const browser = await chromium.launch();
try {
	const file = join(dir, "card.html");
	writeFileSync(file, html);
	const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
	await page.goto(`file://${file}`);
	/* Every face loaded before a thing is measured or drawn. */
	await page.evaluate(() => Promise.all([...document.fonts].map((font) => font.load())));
	const placed = await page.evaluate(
		([source, ...args]) => new Function(`return (${source})`)()(...args),
		[draw.toString(), options, GLYPHS, FIELD_WORDS, MINE, PROJECT_WORDS, colors.paper, colors.glow],
	);
	await page.locator("#card").screenshot({ path: out });
	console.log(`${out}, seed ${seed}: ${placed.join(", ")}`);
} finally {
	await browser.close();
	rmSync(dir, { recursive: true, force: true });
}
