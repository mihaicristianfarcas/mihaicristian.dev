/* The hunt's end (see the hunt in field.js).

   The last hint's last word, astra, is a button, there for as long as the
   hunt is found (field.js remembers). It shows only when it's found by the
   pointer, as every hint does: its letters are the field's own, and it has
   none of its own but a button's corners. Pressed, every character on the
   screen pours away, in a wave from it, into a new screen: the page's
   letters into its text, and the whole floor into a frame round the
   screen, which draws round from its corners as a button's border does.
   Back plays it the other way, and the page is built again from the new
   screen's characters, the frame's going back into the floor.

   The motion is Tahara's intro (github.com/mihaicristianfarcas/tahara,
   src/scripts/ascii/swarm.js): build, never fade. Each letter that's built
   is sampled into points, and characters fly to them, paired along a
   Hilbert curve so neighbours stay neighbours, riding a slow flow field so
   they pour and curl rather than travel in lines. A letter's real self
   appears under its characters once they're all in, and they melt into
   it. Bigger things take longer to arrive (durFor). Under reduced motion
   nothing travels: each screen is there at once.

   Drawn on a canvas over everything, only while something moves. */

type Floor = {
	cols: number;
	seen: number;
	cw: number;
	ch: number;
	dpr: number;
	glyphs: Uint16Array;
	heat: Float32Array;
	taken: Uint8Array;
};
type FieldCanvas = HTMLCanvasElement & {
	floor?: () => Floor;
	hush?: (on: boolean) => void;
	glow?: (cells: number[], heat: number) => void;
	huntEnd?: HuntEnd;
};
/* Where astra is in the field, in CSS px. */
type HuntEnd = { x: number; y: number; w: number; h: number };

const still = matchMedia("(prefers-reduced-motion: reduce)");
const root = document.documentElement;

/* ---- shared pieces, from Tahara's core.js ---- */

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (e0: number, e1: number, x: number) => {
	const u = clamp((x - e0) / (e1 - e0), 0, 1);
	return u * u * (3 - 2 * u);
};
const easeIO = (p: number) =>
	p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
/* The bigger the thing, the longer it takes to arrive, within about 2:1. */
const durFor = (w: number, h: number) =>
	clamp(820 + 1.1 * Math.sqrt(Math.max(0, w * h)), 850, 1900);
const rnd = (n: number) => (Math.random() * n) | 0;

/* --ease-out (cubic-bezier(0.23, 1, 0.32, 1)), the buttons' easing, and its
   inverse: when it reaches a given progress. */
const bez = (a: number, b: number, s: number) =>
	3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
const solve = (f: (s: number) => number, v: number) => {
	let lo = 0;
	let hi = 1;
	for (let i = 0; i < 24; i++) {
		const mid = (lo + hi) / 2;
		if (f(mid) < v) lo = mid;
		else hi = mid;
	}
	return (lo + hi) / 2;
};
const easeOut = (t: number) => bez(1, 1, solve((s) => bez(0.23, 0.32, s), clamp(t, 0, 1)));
const easeOutInverse = (p: number) =>
	bez(0.23, 0.32, solve((s) => bez(1, 1, s), clamp(p, 0, 1)));

/* What a character in flight shows: a stroke along its way when it's
   quick, else itself. */
const code = (s: string) => s.charCodeAt(0);
const slopeGlyph = (tx: number, ty: number) => {
	const ax = Math.abs(tx);
	const ay = Math.abs(ty);
	if (ay < ax * 0.4) return 45; // -
	if (ay > ax * 3) return 124; // |
	return tx * ty > 0 ? 92 : 47; // \ or /
};
/* What a point of a letter is drawn with, by how much of it the letter
   covers. */
const HEAVY = [..."@#%"].map(code);
const MID = [..."%*#"].map(code);
const LIGHT = [..."+=*"].map(code);
const glyphFor = (cover: number) =>
	(cover > 0.75 ? HEAVY : cover > 0.5 ? MID : LIGHT)[rnd(3)];

/* Hilbert-curve order: sorting two shapes by it and pairing them rank for
   rank keeps neighbours together, so one pours into the other like a
   liquid instead of every character crossing the screen. */
function hilbert(x: number, y: number) {
	let d = 0;
	for (let s = 512; s > 0; s >>= 1) {
		const rx = (x & s) > 0 ? 1 : 0;
		const ry = (y & s) > 0 ? 1 : 0;
		d += s * s * ((3 * rx) ^ ry);
		if (ry === 0) {
			if (rx === 1) {
				x = s - 1 - x;
				y = s - 1 - y;
			}
			const t = x;
			x = y;
			y = t;
		}
	}
	return d;
}
function curveOrder(xs: ArrayLike<number>, ys: ArrayLike<number>, n: number) {
	let x0 = Infinity;
	let x1 = -Infinity;
	let y0 = Infinity;
	let y1 = -Infinity;
	for (let i = 0; i < n; i++) {
		x0 = Math.min(x0, xs[i]);
		x1 = Math.max(x1, xs[i]);
		y0 = Math.min(y0, ys[i]);
		y1 = Math.max(y1, ys[i]);
	}
	const sx = 1023 / Math.max(1e-6, x1 - x0);
	const sy = 1023 / Math.max(1e-6, y1 - y0);
	const key = new Float64Array(n);
	for (let i = 0; i < n; i++)
		key[i] = hilbert(((xs[i] - x0) * sx) | 0, ((ys[i] - y0) * sy) | 0);
	return Int32Array.from({ length: n }, (_, i) => i).sort(
		(a, b) => key[a] - key[b] || a - b,
	);
}

/* A slow flow with no sources or sinks (a sum of drifting shear waves).
   Characters in transit ride its eddies. */
const FLOW = [
	[1, 0, 1 / 520, 0.00031, 0.0, 1],
	[0.5, 0.866, 1 / 380, -0.00043, 1.7, 0.8],
	[-0.5, 0.866, 1 / 270, 0.00052, 4.1, 0.6],
	[0.966, -0.259, 1 / 900, 0.00021, 2.6, 0.9],
];
const FLOW_N = 1 / (FLOW.reduce((s, w) => s + w[5], 0) * 0.55);
let FX = 0;
let FY = 0;
function flow(x: number, y: number, t: number) {
	let fx = 0;
	let fy = 0;
	for (const w of FLOW) {
		const c = Math.cos((w[0] * x + w[1] * y) * w[2] * 6.2832 + w[3] * t + w[4]) * w[5];
		fx += c * w[1];
		fy -= c * w[0];
	}
	FX = fx * FLOW_N;
	FY = fy * FLOW_N;
}

/* A canvas font for an element's computed style. */
const fontOf = (cs: CSSStyleDeclaration) =>
	`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
const measure = document.createElement("canvas").getContext("2d", {
	willReadFrequently: true,
})!;
/* Where the baseline sits in the box a Range gives for a letter. */
const ascents = new Map<string, [number, number]>();
function baselineOf(font: string, top: number, height: number) {
	let m = ascents.get(font);
	if (!m) {
		measure.font = font;
		const t = measure.measureText("Hg");
		m = [t.fontBoundingBoxAscent, t.fontBoundingBoxDescent];
		ascents.set(font, m);
	}
	return m[0] + m[1] > 0 ? top + (height + m[0] - m[1]) / 2 : top + height * 0.78;
}
/* One letter's shape, as points `step` px apart: [dx, dy, cover, ...] from
   its origin on the baseline. */
const shapes = new Map<string, Float32Array>();
function glyphPoints(font: string, chr: string, step: number) {
	const key = `${font}|${chr}|${step.toFixed(2)}`;
	let pts = shapes.get(key);
	if (pts) return pts;
	const S = 2;
	measure.setTransform(1, 0, 0, 1, 0, 0);
	measure.font = font;
	const m = measure.measureText(chr);
	const l = Math.floor(-m.actualBoundingBoxLeft) - 1;
	const r = Math.ceil(m.actualBoundingBoxRight) + 1;
	const t = Math.floor(-m.actualBoundingBoxAscent) - 1;
	const b = Math.ceil(m.actualBoundingBoxDescent) + 1;
	const W = Math.max(1, (r - l) * S);
	const H = Math.max(1, (b - t) * S);
	const cv = measure.canvas;
	if (cv.width < W || cv.height < H) {
		cv.width = Math.max(cv.width, W);
		cv.height = Math.max(cv.height, H);
	}
	measure.clearRect(0, 0, W, H);
	measure.setTransform(S, 0, 0, S, -l * S, -t * S);
	measure.font = font;
	measure.textAlign = "left";
	measure.textBaseline = "alphabetic";
	measure.fillStyle = "#000";
	measure.fillText(chr, 0, 0);
	const data = measure.getImageData(0, 0, W, H).data;
	const out: number[] = [];
	const c = Math.max(1, Math.round(step * S));
	for (let y0 = 0; y0 + c <= H + c / 2; y0 += c)
		for (let x0 = 0; x0 + c <= W + c / 2; x0 += c) {
			let acc = 0;
			let n = 0;
			for (let yy = y0; yy < Math.min(H, y0 + c); yy++)
				for (let xx = x0; xx < Math.min(W, x0 + c); xx++) {
					acc += data[(yy * W + xx) * 4 + 3];
					n++;
				}
			const a = n ? acc / n / 255 : 0;
			if (a > 0.3) out.push(l + (x0 + c / 2) / S, t + (y0 + c / 2) / S, a);
		}
	pts = Float32Array.from(out);
	shapes.set(key, pts);
	return pts;
}

/* ---- the screen's characters ---- */

/* The inks a character can be drawn in. */
const INK = 0;
const MUTED = 1;
const GLOW = 2;
const LINE = 3;
const inkNames = ["--ink", "--muted", "--field-glow", "--accent-line"];

/* One letter of the page, where it is and as it's set. */
type Letter = {
	chr: string;
	font: string;
	color: string;
	ink: number;
	size: number;
	left: number;
	top: number;
	width: number;
	height: number;
	base: number;
	css: Partial<CSSStyleDeclaration>;
};
/* Something on the screen that's built as one: its letters, and what to
   do once they're all in. */
type Item = { el: HTMLElement; rect: DOMRect; letters: Letter[] };

const inView = (r: DOMRect) =>
	r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;

/* The letters of every element matched by `selector` inside `scope` that
   are on screen, each element an item. */
function itemsIn(scope: Element, selector: string, muted: string): Item[] {
	const items: Item[] = [];
	const range = document.createRange();
	for (const el of scope.querySelectorAll<HTMLElement>(selector)) {
		const rect = el.getBoundingClientRect();
		if (!inView(rect)) continue;
		const letters: Letter[] = [];
		const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		for (let node: Node | null; (node = walker.nextNode()); ) {
			const parent = node.parentElement!;
			/* A nested item builds its own letters. */
			if (parent.closest(selector) !== el) continue;
			/* Laid out, even if not yet shown: what's about to be built is. */
			if (parent.closest(".sr-only") || !parent.checkVisibility()) continue;
			const cs = getComputedStyle(parent);
			const font = fontOf(cs);
			const text = (node as Text).data;
			for (let i = 0; i < text.length; ) {
				const len = (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
				const chr = text.slice(i, i + len);
				if (!/\s/.test(chr)) {
					range.setStart(node, i);
					range.setEnd(node, i + len);
					const b = range.getClientRects()[0];
					if (b && b.width > 0 && inView(b))
						letters.push({
							chr,
							font,
							color: cs.color,
							ink: cs.color === muted ? MUTED : INK,
							size: parseFloat(cs.fontSize),
							left: b.left,
							top: b.top,
							width: b.width,
							height: b.height,
							base: baselineOf(font, b.top, b.height),
							css: {
								fontFamily: cs.fontFamily,
								fontSize: cs.fontSize,
								fontWeight: cs.fontWeight,
								fontStyle: cs.fontStyle,
								fontVariationSettings: cs.fontVariationSettings,
								color: cs.color,
							},
						});
				}
				i += len;
			}
		}
		if (letters.length) items.push({ el, rect, letters });
	}
	return items;
}

/* ---- the motion ---- */

/* A character where the motion starts: a letter of the page, set as it is
   until it leaves, or a cell of the floor, which comes up to the glow as
   the wave reaches it. */
type Source = {
	x: number; // its middle, in CSS px
	y: number;
	size: number;
	code: number;
	ink: number;
	from: number; // its opacity at first
	to: number; // and once the wave has reached it
	wake: number; // when the wave reaches it, in ms
	leave?: number; // when it leaves, if not soon after
	letter?: Letter;
	cell?: number; // a floor cell's index in the field
};
/* A point where the motion ends. */
type Point = {
	x: number;
	y: number;
	size: number;
	code: number;
	ink: number;
	alpha: number;
	at: number; // when it's reached
	group: number;
	cell?: number; // a floor cell's index in the field, for the floor's
	reveal?: number; // when it melts, if not with its group
};
/* A group of points shown as one once they're in: a letter, or the floor.
   `cool`: each of its characters is handed to the field as it lands, and
   the field fades it as it fades its own, rather than melting into
   something. */
type Group = { reveal: number; show?: () => void; cool?: boolean };
/* A picture on the page, in its frame, which fades from `t0` over `dur`,
   away (`out`) or in. It's the page's own element that fades, not a copy of
   it on the canvas, so its corners and its hairline come and go with it. */
type Picture = { el: HTMLElement; t0: number; dur: number; out: boolean };
/* The frame's line, drawing round from two corners as a button's border
   does (`grow`), or drawing back into them. */
type Line = { rect: DOMRect; t0: number; dur: number; grow: boolean };

const GO = 700; // the letters' arrival is timed from here
const WAVE = 500; // how long the wave takes to cross the screen
const MELT = 170; // how long landed characters take to melt into a letter
const BACK = 1.5; // how much quicker Back plays than the way in
const FADE = 1300; // how long a picture takes to come in on Back
const FLOOR_GLOW = 0.6; // how lit the floor's characters land on Back
const BUDGET = 18000; // characters in flight at most

type Motion = {
	n: number;
	sx: Float32Array;
	sy: Float32Array;
	ss: Float32Array;
	sc: Uint16Array;
	sk: Uint8Array;
	sf: Float32Array;
	st: Float32Array;
	sw: Float32Array;
	letters: (Letter | undefined)[];
	qx: Float32Array;
	qy: Float32Array;
	qs: Float32Array;
	qc: Uint16Array;
	qk: Uint8Array;
	qa: Float32Array;
	qL: Float32Array;
	qR: Float32Array;
	qcool: Uint8Array;
	qcell: Int32Array;
	qgiven: Uint8Array;
	ps: Int32Array;
	pq: Int32Array;
	pf: Uint8Array;
	pt: Float32Array;
	pb: Float32Array;
	lx: Float32Array;
	ly: Float32Array;
	events: [number, () => void][];
	pictures: Picture[];
	line?: Line;
	end: number;
	done: () => void;
};

const canvas = document.createElement("canvas");
canvas.className = "finale-canvas";
canvas.setAttribute("aria-hidden", "true");
const ctx = canvas.getContext("2d")!;
let dpr = 1;
let inks: string[] = [];
/* Each character in each ink, drawn once, big, to be copied from. */
const atlas = document.createElement("canvas");
const actx = atlas.getContext("2d")!;
const AT = 48; // its glyphs' size, in px
let aw = 0; // a cell of it
let ah = 0;
const FIRST = 33; // the characters it holds: ! to ~
const COUNT = 94;
const STAR = code("*"); // for a letter it doesn't hold

function prepare() {
	dpr = Math.min(devicePixelRatio || 1, 2);
	canvas.width = Math.round(innerWidth * dpr);
	canvas.height = Math.round(innerHeight * dpr);
	if (!canvas.isConnected) document.body.append(canvas);
	if (!layer.isConnected) document.body.append(layer);
	const css = getComputedStyle(root);
	inks = inkNames.map((name) => css.getPropertyValue(name).trim());
	const mono = css.getPropertyValue("--mono");
	actx.font = `${AT}px ${mono}`;
	aw = Math.ceil(actx.measureText("M").width) + 4;
	ah = Math.ceil(AT * 1.3);
	atlas.width = aw * COUNT;
	atlas.height = ah * inks.length;
	actx.font = `${AT}px ${mono}`;
	actx.textAlign = "center";
	actx.textBaseline = "middle";
	inks.forEach((ink, k) => {
		actx.fillStyle = ink;
		for (let g = 0; g < COUNT; g++)
			actx.fillText(String.fromCharCode(FIRST + g), g * aw + aw / 2, k * ah + ah / 2);
	});
}

let motion: Motion | null = null;
let clock = 0;
let speed = 1;
let frameId = 0;
let last = 0;

/* The letters' real selves, shown one by one as their characters land. */
const layer = document.createElement("div");
layer.className = "finale-layer";
layer.setAttribute("aria-hidden", "true");

/* Plan a motion from `sources` to `items` (letters to build) and `extra`
   points (the frame, the floor). */
function plan(
	sources: Source[],
	items: { item: Item; show: () => void }[],
	extra: { points: Point[]; groups: Group[] }[],
	pictures: Picture[],
	line: Line | undefined,
	done: () => void,
): Motion {
	const points: Point[] = [];
	const groups: Group[] = [];
	const events: [number, () => void][] = [];

	/* The letters: each sampled into points, reached in reading order, in
	   a time that grows with its element. Finer where there's room. */
	const sample = (grain: number) => {
		const out = {
			pts: [] as Point[],
			grps: [] as Group[],
			swaps: [] as [number, () => void][],
		};
		for (const { item, show } of items) {
			const D = durFor(item.rect.width, item.rect.height);
			const n = item.letters.length;
			const spans: HTMLSpanElement[] = [];
			let swap = GO;
			item.letters.forEach((l, k) => {
				const o = k / Math.max(1, n - 1);
				const step = clamp(l.size * 0.052, 1.3, 3.6) * grain;
				const pts = glyphPoints(l.font, l.chr, step);
				const group = out.grps.length;
				let reveal = GO + D * (0.34 + 0.52 * o + 0.03) + 30;
				for (let i = 0; i < pts.length; i += 3) {
					const at = GO + D * (0.34 + 0.52 * o + 0.06 * Math.random());
					reveal = Math.max(reveal, at + 30);
					out.pts.push({
						x: l.left + pts[i],
						y: l.base + pts[i + 1],
						size: step * 1.25,
						code: glyphFor(pts[i + 2]),
						ink: l.ink,
						alpha: 1,
						at,
						group,
					});
				}
				swap = Math.max(swap, reveal);
				const span = document.createElement("span");
				span.textContent = l.chr;
				Object.assign(span.style, l.css, {
					left: `${l.left}px`,
					top: `${l.top}px`,
					height: `${l.height}px`,
					lineHeight: `${l.height}px`,
				});
				spans.push(span);
				out.grps.push({ reveal, show: () => layer.append(span) });
			});
			/* Once all its letters are in, the element itself, and its
			   letters' stand-ins go. */
			out.swaps.push([
				swap + 1,
				() => {
					show();
					for (const span of spans) span.remove();
				},
			]);
		}
		return out;
	};
	/* The floor takes what it needs; the letters are sampled into what's
	   left, never fewer than enough to read. */
	const room = Math.max(1500, BUDGET - extra.reduce((s, e) => s + e.points.length, 0));
	let grain = 1;
	let S = sample(grain);
	for (let tries = 0; tries < 3 && S.pts.length > room; tries++) {
		grain *= Math.sqrt(S.pts.length / room) * 1.06;
		S = sample(grain);
	}
	points.push(...S.pts);
	groups.push(...S.grps);
	events.push(...S.swaps);
	for (const e of extra) {
		const offset = groups.length;
		for (const p of e.points) points.push({ ...p, group: p.group + offset });
		groups.push(...e.groups);
	}
	let end = line ? line.t0 + line.dur : GO;
	for (const g of groups) {
		if (g.show) events.push([g.reveal, g.show]);
		end = Math.max(end, g.reveal + (g.cool ? 0 : MELT));
	}
	for (const p of points) if (p.reveal) end = Math.max(end, p.reveal + MELT);
	for (const [t] of events) end = Math.max(end, t);
	for (const p of pictures) end = Math.max(end, p.t0 + p.dur);
	events.sort((a, b) => a[0] - b[0]);

	/* Pair the sources with the points along the curve. Where there are
	   more points, the extra ones split off a source as it leaves, hidden
	   under it at first; where there are more sources, the extra ones merge
	   into a point as they arrive. */
	const nS = sources.length;
	const nQ = points.length;
	const sx = Float32Array.from(sources, (s) => s.x);
	const sy = Float32Array.from(sources, (s) => s.y);
	const qx = Float32Array.from(points, (p) => p.x);
	const qy = Float32Array.from(points, (p) => p.y);
	const sOrd = curveOrder(sx, sy, nS);
	const qOrd = curveOrder(qx, qy, nQ);
	const n = nS && nQ ? Math.max(nS, nQ) : 0;
	const m: Motion = {
		n,
		sx,
		sy,
		ss: Float32Array.from(sources, (s) => s.size),
		sc: Uint16Array.from(sources, (s) => s.code),
		sk: Uint8Array.from(sources, (s) => s.ink),
		sf: Float32Array.from(sources, (s) => s.from),
		st: Float32Array.from(sources, (s) => s.to),
		sw: Float32Array.from(sources, (s) => s.wake),
		letters: sources.map((s) => s.letter),
		qx,
		qy,
		qs: Float32Array.from(points, (p) => p.size),
		qc: Uint16Array.from(points, (p) => p.code),
		qk: Uint8Array.from(points, (p) => p.ink),
		qa: Float32Array.from(points, (p) => p.alpha),
		qL: Float32Array.from(points, (p) => p.at),
		qR: Float32Array.from(points, (p) => p.reveal ?? groups[p.group].reveal),
		qcool: Uint8Array.from(points, (p) => (groups[p.group].cool ? 1 : 0)),
		qcell: Int32Array.from(points, (p) => p.cell ?? -1),
		qgiven: new Uint8Array(points.length),
		ps: new Int32Array(n),
		pq: new Int32Array(n),
		pf: new Uint8Array(n),
		pt: new Float32Array(n),
		pb: new Float32Array(n),
		lx: new Float32Array(n),
		ly: new Float32Array(n),
		events,
		pictures,
		line,
		end: end + 60,
		done,
	};
	for (let p = 0; p < n; p++) {
		const si = Math.floor((p * nS) / n);
		const qi = Math.floor((p * nQ) / n);
		const s = sOrd[si];
		const q = qOrd[qi];
		m.ps[p] = s;
		m.pq[p] = q;
		m.pf[p] =
			(p === 0 || Math.floor(((p - 1) * nS) / n) !== si ? 1 : 0) |
			(p === 0 || Math.floor(((p - 1) * nQ) / n) !== qi ? 2 : 0);
		/* It leaves as the wave reaches it, and soon enough to arrive. */
		const leave = sources[s].leave ?? m.sw[s] + 40 + 140 * Math.random();
		m.pt[p] = Math.max(0, Math.min(leave, m.qL[q] - 160));
		/* Neighbours bend the same way, so they travel in streams. */
		m.pb[p] = Math.sin(sx[s] * 0.011 + sy[s] * 0.007) * Math.cos(sy[s] * 0.009) * 0.35;
		m.lx[p] = sx[s];
		m.ly[p] = sy[s];
	}
	return m;
}

/* Draw a character from the atlas, its middle at x, y (CSS px). */
function glyph(c: number, ink: number, size: number, x: number, y: number, alpha: number) {
	if (alpha <= 0.004) return;
	let g = c - FIRST;
	if (g < 0 || g >= COUNT) g = STAR - FIRST;
	const k = (size / AT) * dpr;
	const w = aw * k;
	const h = ah * k;
	/* In steps too small to see, so it's seldom set. */
	const a = alpha >= 1 ? 1 : Math.round(alpha * 48) / 48;
	if (a !== ctx.globalAlpha) ctx.globalAlpha = a;
	ctx.drawImage(atlas, g * aw, ink * ah, aw, ah, x * dpr - w / 2, y * dpr - h / 2, w, h);
}

/* The frame's line, as far round as it's got: from the top left corner
   along the top and down the left, and from the bottom right along the
   bottom and up the right, each `p` of the way. One CSS px, on the same
   pixels as the border it becomes. */
function drawLine(l: Line, Te: number) {
	const k = easeOut((Te - l.t0) / l.dur);
	const p = l.grow ? k : 1 - k;
	if (p <= 0) return;
	const r = l.rect;
	const L = (r.left + 0.5) * dpr;
	const T = (r.top + 0.5) * dpr;
	const R = (r.right - 0.5) * dpr;
	const B = (r.bottom - 0.5) * dpr;
	ctx.globalAlpha = 1;
	ctx.strokeStyle = inks[LINE];
	ctx.lineWidth = dpr;
	ctx.beginPath();
	ctx.moveTo(L, T + (B - T) * p);
	ctx.lineTo(L, T);
	ctx.lineTo(L + (R - L) * p, T);
	ctx.moveTo(R, B - (B - T) * p);
	ctx.lineTo(R, B);
	ctx.lineTo(R - (R - L) * p, B);
	ctx.stroke();
}

const sourceAlpha = (m: Motion, s: number, t: number) =>
	m.sf[s] + (m.st[s] - m.sf[s]) * smooth(m.sw[s], m.sw[s] + 260, t);

function draw(m: Motion, Te: number, fr: number) {
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	for (const p of m.pictures) {
		const a = smooth(p.t0, p.t0 + p.dur, Te);
		/* Visible on its own account, in a page that's hidden, and at its own
		   opacity once the text beside it shows the row they're in. */
		p.el.style.visibility = "visible";
		p.el.style.opacity = `${p.out ? 1 - a : a}`;
	}
	if (m.line) drawLine(m.line, Te);
	const FA = Math.min(innerWidth, innerHeight) * 0.13;
	let font = "";
	const given: number[] = [];
	for (let p = 0; p < m.n; p++) {
		const q = m.pq[p];
		const s = m.ps[p];
		const f = m.pf[p];
		const ts = m.pt[p];
		const L = m.qL[q];
		let x = m.sx[s];
		let y = m.sy[s];
		const letter = m.letters[s];
		if (Te <= ts) {
			/* Where it was, as it was, until it leaves. */
			if (!(f & 1)) continue;
			if (letter) {
				if (letter.font !== font) ctx.font = font = letter.font;
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				ctx.globalAlpha = 1;
				ctx.fillStyle = letter.color;
				ctx.fillText(letter.chr, letter.left, letter.base);
				ctx.setTransform(1, 0, 0, 1, 0, 0);
			} else glyph(m.sc[s], m.sk[s], m.ss[s], x, y, sourceAlpha(m, s, Te));
		} else if (Te < L) {
			const k = (Te - ts) / (L - ts);
			const e = easeIO(k);
			const gx = m.qx[q];
			const gy = m.qy[q];
			const dx = gx - x;
			const dy = gy - y;
			const arc = m.pb[p] * Math.sin(Math.PI * e);
			const bx = x + dx * e - dy * arc;
			const by = y + dy * e + dx * arc;
			flow(bx, by, clock);
			const w = FA * 0.4 * Math.sin(Math.PI * e);
			x = bx + FX * w;
			y = by + FY * w;
			const size = m.ss[s] + (m.qs[q] - m.ss[s]) * e;
			const a0 = sourceAlpha(m, s, Te);
			const a =
				(a0 + (m.qa[q] - a0) * e) *
				(f & 1 ? 1 : smooth(0, 0.16, k)) *
				(f & 2 ? 1 : 1 - smooth(0.6, 1, k));
			/* Itself, a stroke along its way while it's quick, and what it
			   lands as near the end. */
			let c = m.sc[s];
			if (e > 0.8) c = m.qc[q];
			else {
				const vx = (x - m.lx[p]) / fr;
				const vy = (y - m.ly[p]) / fr;
				if (vx * vx + vy * vy > 4) c = slopeGlyph(vx, vy);
			}
			glyph(c, e > 0.5 ? m.qk[q] : m.sk[s], size, x, y, a);
			m.lx[p] = x;
			m.ly[p] = y;
		} else {
			/* Landed: it holds the shape until what it builds is shown, then
			   melts into it. The floor's is the field's as soon as it lands:
			   drawn here this one frame more, and by the field from the
			   next, so there's never a frame with neither. */
			if (!(f & 2)) continue;
			if (m.qcool[q]) {
				if (m.qgiven[q]) continue;
				m.qgiven[q] = 1;
				if (m.qcell[q] >= 0) given.push(m.qcell[q]);
				glyph(m.qc[q], m.qk[q], m.qs[q], m.qx[q], m.qy[q], m.qa[q]);
				continue;
			}
			const u = (Te - m.qR[q]) / MELT;
			if (u >= 1) continue;
			glyph(m.qc[q], m.qk[q], m.qs[q], m.qx[q], m.qy[q], m.qa[q] * (u <= 0 ? 1 : 1 - u));
		}
	}
	ctx.globalAlpha = 1;
	if (given.length) fieldCanvas()?.glow?.(given, FLOOR_GLOW);
}

function frame(now: number) {
	frameId = 0;
	const m = motion;
	if (!m) return;
	const dt = last ? Math.min(now - last, 48) : 16.7;
	last = now;
	clock += dt * speed;
	draw(m, clock, (dt * speed) / 16.7);
	while (m.events.length && m.events[0][0] <= clock) m.events.shift()![1]();
	if (clock >= m.end) finish();
	else frameId = requestAnimationFrame(frame);
}

/* Play a motion, from its first frame, which looks just like the screen it
   starts from: `swap` is done in that frame, under it. `pace`: how much
   quicker than as planned. */
function play(m: Motion, swap: () => void, pace = 1) {
	finish();
	motion = m;
	clock = 0;
	speed = pace;
	last = 0;
	draw(m, 0, 1);
	swap();
	frameId = requestAnimationFrame(frame);
}

/* Jump to the end of what's playing. What it ends on takes the canvas's
   place in the same frame. */
function finish() {
	const m = motion;
	if (!m) return;
	motion = null;
	cancelAnimationFrame(frameId);
	frameId = 0;
	for (const [, fn] of m.events) fn();
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	for (const { el } of m.pictures) {
		el.style.removeProperty("visibility");
		el.style.removeProperty("opacity");
	}
	m.done();
}

/* Don't make anyone wait for it: any sign of impatience plays the rest
   four times as fast. */
const hurry = () => {
	if (motion) speed = Math.max(speed, 4);
};
addEventListener("keydown", hurry);
addEventListener("wheel", hurry, { passive: true });
addEventListener("pointerdown", hurry);

/* ---- the floor ---- */

const fieldCanvas = () => document.querySelector<FieldCanvas>("canvas.field");
const fieldSize = () =>
	parseFloat(getComputedStyle(root).getPropertyValue("--text-field")) || 11;
const far = () => Math.hypot(innerWidth, innerHeight);

/* Every cell of the floor on screen, as a character, the wave reaching it
   by its distance from `origin`. */
function floorCells(origin: { x: number; y: number }, to: number): Source[] {
	const f = fieldCanvas()?.floor?.();
	if (!f) return [];
	const out: Source[] = [];
	const cw = f.cw / f.dpr;
	const ch = f.ch / f.dpr;
	const size = fieldSize();
	for (let r = 0; r < f.seen; r++)
		for (let c = 0; c < f.cols; c++) {
			const i = r * f.cols + c;
			const g = f.glyphs[i];
			if (!g || g < FIRST || g >= FIRST + COUNT) continue;
			const x = (c + 0.5) * cw;
			const y = (r + 0.5) * ch;
			if (x > innerWidth) continue;
			out.push({
				x,
				y,
				size,
				code: g,
				ink: GLOW,
				from: f.heat[i],
				to,
				wake: (WAVE * Math.hypot(x - origin.x, y - origin.y)) / far(),
				cell: i,
			});
		}
	return out;
}

/* Letters as sources, leaving as the wave from `origin` reaches them. */
function letterSources(items: Item[], origin: { x: number; y: number }) {
	const out: Source[] = [];
	for (const it of items)
		for (const l of it.letters) {
			const x = l.left + l.width / 2;
			const y = l.base - l.size * 0.36;
			const c = l.chr.charCodeAt(0);
			out.push({
				x,
				y,
				size: l.size,
				code: l.chr.length === 1 && c >= FIRST && c < FIRST + COUNT ? c : STAR,
				ink: l.ink,
				from: 1,
				to: 1,
				wake: (WAVE * Math.hypot(x - origin.x, y - origin.y)) / far(),
				letter: l,
			});
		}
	return out;
}

const middle = (el: Element) => {
	const r = el.getBoundingClientRect();
	return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/* ---- the frame ---- */

/* The frame's line as points along it, each with how far round the line
   has to have drawn to reach it, from its corner. */
function frameMarks(rect: DOMRect) {
	const marks: { x: number; y: number; code: number; reach: number }[] = [];
	const step = 3;
	const { left, top, right, bottom } = rect;
	const edge = (x0: number, y0: number, x1: number, y1: number, c: number, from: boolean) => {
		const len = Math.hypot(x1 - x0, y1 - y0);
		const n = Math.max(1, Math.round(len / step));
		for (let i = 0; i <= n; i++) {
			const t = i / n;
			marks.push({
				x: x0 + (x1 - x0) * t,
				y: y0 + (y1 - y0) * t,
				code: c,
				reach: from ? t : 1 - t,
			});
		}
	};
	/* The top and the left from the top left corner, the bottom and the
	   right from the bottom right. */
	edge(left, top + 0.5, right, top + 0.5, 45, true);
	edge(right - 0.5, top, right - 0.5, bottom, 124, false);
	edge(right, bottom - 0.5, left, bottom - 0.5, 45, true);
	edge(left + 0.5, bottom, left + 0.5, top, 124, false);
	return marks;
}

/* ---- the screens ---- */

const muted = () => {
	const probe = document.createElement("span");
	probe.style.color = "var(--muted)";
	document.body.append(probe);
	const c = getComputedStyle(probe).color;
	probe.remove();
	return c;
};

/* What's built letter by letter: the page's text blocks and buttons. */
const BLOCKS = "h1, h2, h3, p, li, dt, dd, figcaption, blockquote, td, th, .btn, time";

/* The page's pictures, but for the ones its links show under the pointer
   (.preview), which are on the page all along without being seen. All of
   them go at once. They come in one after another, as the wave from
   `origin` reaches them, while the text beside them is built. */
const picturesIn = (scope: Element, origin: { x: number; y: number }, out: boolean): Picture[] =>
	[...scope.querySelectorAll("img, video")]
		.filter((el) => !el.closest(".preview"))
		.map((el) => el.closest<HTMLElement>(".thumb, .frame") ?? (el as HTMLElement))
		.filter((el) => inView(el.getBoundingClientRect()) && el.checkVisibility())
		.map((el) => {
			const { x, y } = middle(el);
			const wake = (WAVE * Math.hypot(x - origin.x, y - origin.y)) / far();
			return out
				? { el, t0: 0, dur: GO * 0.8, out }
				: { el, t0: GO + wake, dur: FADE, out };
		});

let open = false;
const button = () => document.querySelector<HTMLButtonElement>(".hunt-end");
const finale = () => document.querySelector<HTMLElement>(".finale");
const shellOf = () => document.querySelector<HTMLElement>(".shell");

/* The hunt is over, or was on an earlier visit: the button goes over
   astra, wherever the field has written it. */
const place = ({ x, y, w, h }: HuntEnd) => {
	const b = button();
	if (!b) return;
	Object.assign(b.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
	b.hidden = false;
};
document.addEventListener("hunt:end", (event) => place((event as CustomEvent<HuntEnd>).detail));
/* Announced before this ran, on a load where the hunt starts at its end. */
const announced = fieldCanvas()?.huntEnd;
if (announced) place(announced);

/* Pressed: the screen pours away into the new one. */
function enter() {
	const f = finale();
	const b = button();
	const shell = shellOf();
	if (!f || !b || !shell || open) return;
	open = true;
	finish();
	const field = fieldCanvas();
	const show = () => {
		f.hidden = false;
		root.dataset.finale = "";
		shell.inert = true;
		b.inert = true;
		field?.hush?.(true);
	};
	const focus = () =>
		f.querySelector<HTMLElement>("[data-finale-focus]")?.focus({ preventScroll: true });
	if (still.matches) {
		show();
		f.dataset.framed = "";
		for (const el of f.querySelectorAll("[data-part]")) el.removeAttribute("data-build");
		focus();
		return;
	}
	prepare();
	const tone = muted();
	const o = middle(b);
	/* Measured before the swap: what's on screen now, and the new screen
	   laid out, unseen, where it will be. */
	const from = itemsIn(shell, BLOCKS, tone);
	const pictures = picturesIn(shell, o, true);
	const floor = floorCells(o, 0.6);
	f.hidden = false;
	const to = itemsIn(f, "[data-part]", tone);
	/* The floor builds the frame: each character lands where the line has
	   got to, as it gets there, and melts into it. */
	const rect = f.querySelector(".finale-frame")!.getBoundingClientRect();
	const D = durFor(rect.width, rect.height);
	const line: Line = { rect, t0: GO + D * 0.3, dur: D * 0.6, grow: true };
	const frame: Point[] = frameMarks(rect).map((mk) => {
		const at = line.t0 + line.dur * easeOutInverse(mk.reach);
		return {
			x: mk.x,
			y: mk.y,
			size: 5,
			code: mk.code,
			ink: LINE,
			alpha: 1,
			at,
			group: 0,
			reveal: at + 20,
		};
	});
	play(
		plan(
			[...letterSources(from, o), ...floor],
			to.map((item) => ({ item, show: () => item.el.removeAttribute("data-build") })),
			[{ points: frame, groups: [{ reveal: line.t0 + line.dur }] }],
			pictures,
			line,
			() => {
				f.dataset.framed = "";
				layer.replaceChildren();
			},
		),
		show,
	);
	focus();
}

/* Back: the new screen pours away, and the page is built again from its
   characters, the frame drawing back into its corners as its characters
   go back into the floor. */
function leave(instant = false) {
	const f = finale();
	const b = button();
	const shell = shellOf();
	if (!f || !shell || !open) return;
	open = false;
	finish();
	const field = fieldCanvas();
	const reset = () => {
		f.hidden = true;
		delete f.dataset.framed;
		for (const el of f.querySelectorAll("[data-part]")) el.setAttribute("data-build", "");
		delete root.dataset.finale;
		shell.inert = false;
		if (b) b.inert = false;
		for (const el of shell.querySelectorAll<HTMLElement>("[data-shown]")) {
			el.style.removeProperty("visibility");
			delete el.dataset.shown;
		}
		field?.hush?.(false);
	};
	if (instant || still.matches) {
		reset();
		if (!instant) b?.focus({ preventScroll: true });
		return;
	}
	prepare();
	const tone = muted();
	const back = f.querySelector<HTMLElement>("[data-finale-back]");
	const o = back ? middle(back) : { x: innerWidth / 2, y: innerHeight / 2 };
	const from = itemsIn(f, "[data-part]", tone);
	/* The frame's characters, each showing on the line just before the line
	   leaves it, and leaving as it does. */
	const rect = f.querySelector(".finale-frame")!.getBoundingClientRect();
	const line: Line = { rect, t0: 80, dur: 900, grow: false };
	const frameChars: Source[] = frameMarks(rect)
		.filter((_, i) => i % 2 === 0)
		.map((mk) => {
			const leave = line.t0 + line.dur * easeOutInverse(1 - mk.reach);
			return {
				x: mk.x,
				y: mk.y,
				size: 5,
				code: mk.code,
				ink: LINE,
				from: 0,
				to: 1,
				wake: leave - 120,
				leave,
			};
		});
	/* The page under it, laid out but unseen, letter by letter, each of its
	   elements shown as it's built; and the whole floor, each of whose
	   characters is the field's again as it lands, glowing as it landed,
	   for the field to fade as it fades where the pointer's been. Once
	   they're all in, the field follows the pointer again. */
	const to = itemsIn(shell, BLOCKS, tone);
	const pictures = picturesIn(shell, o, false);
	const Df = durFor(innerWidth, innerHeight);
	const cells = floorCells(o, 0);
	const floor: Point[] = cells.map((c) => ({
		x: c.x,
		y: c.y,
		size: c.size,
		code: c.code,
		ink: GLOW,
		alpha: FLOOR_GLOW,
		at: GO + Df * (0.3 + 0.5 * Math.random()),
		group: 0,
		cell: c.cell,
	}));
	const floorReveal = Math.max(GO, ...floor.map((p) => p.at)) + 30;
	play(
		plan(
			[...letterSources(from, o), ...frameChars],
			to.map((item) => ({
				item,
				show: () => {
					item.el.style.visibility = "visible";
					item.el.dataset.shown = "";
				},
			})),
			[
				{
					points: floor,
					groups: [
						{
							reveal: floorReveal,
							cool: true,
							show: () => field?.hush?.(false),
						},
					],
				},
			],
			pictures,
			line,
			() => {
				reset();
				layer.replaceChildren();
				b?.focus({ preventScroll: true });
			},
		),
		/* The new screen goes in the frame its characters are first drawn
		   in, the frame's line included, so nothing seems to change. */
		() => {
			f.hidden = true;
			delete f.dataset.framed;
		},
		BACK,
	);
}

document.addEventListener("click", (event) => {
	const target = event.target as Element;
	if (target.closest?.(".hunt-end")) enter();
	else if (target.closest?.("[data-finale-back]")) leave();
});
document.addEventListener("keydown", (event) => {
	if (event.key === "Escape" && open) leave();
});
/* A navigation ends it at once: the page it was built over is going. */
document.addEventListener("astro:before-swap", () => {
	finish();
	leave(true);
});
/* A new size lays everything out again: whatever's playing ends where it
   would have. */
addEventListener("resize", () => {
	finish();
	if (canvas.isConnected) {
		canvas.width = Math.round(innerWidth * dpr);
		canvas.height = Math.round(innerHeight * dpr);
	}
});

/* A module, so none of this is global. */
export {};
