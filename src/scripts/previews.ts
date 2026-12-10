/* A project's picture by its link on the homepage (see .preview in
   global.css), while the pointer or the keys' focus is on the link. The
   pictures are in the page from the start and load with it, so one is there
   the moment it's asked for. This only says which, and where.

   Listens on the document, so it goes on across navigations. */

let shown: HTMLElement | undefined;

const linkAt = (target: EventTarget | null) =>
	(target as Element | null)?.closest?.<HTMLAnchorElement>(".story a") ?? null;

function hide() {
	shown?.removeAttribute("data-open");
	shown = undefined;
}

/* Over the link, centered on it and within the text's column, or under it
   where there's no room above. A link that breaks across lines has a box on
   each: the picture goes by the one the pointer is on. */
function show(link: HTMLAnchorElement, y?: number) {
	const preview = document.querySelector<HTMLElement>(
		`.preview[data-for="${link.getAttribute("href")}"]`,
	);
	if (preview === shown) return;
	hide();
	if (!preview) return;

	const boxes = [...link.getClientRects()];
	const box =
		boxes.find((b) => y !== undefined && y >= b.top && y <= b.bottom) ?? boxes[0];
	const page = preview.offsetParent!.getBoundingClientRect();
	const width = preview.offsetWidth;
	const height = preview.offsetHeight;
	/* Three quarters of a line from the middle of the link's: clear of the
	   link's border, and over the whole of the next line of text, so the
	   card's edge never cuts through its letters. */
	const line = parseFloat(getComputedStyle(link).lineHeight);
	const center = box.top + box.height / 2;
	const over = center - line * 0.75 - height;
	const under = center + line * 0.75;
	/* The page fades out at the screen's top, so a picture keeps clear. */
	const fade = document.querySelector(".edges.top")?.clientHeight ?? 0;

	const middle = box.left + box.width / 2 - page.left;
	const left = Math.max(0, Math.min(middle - width / 2, page.width - width));
	const above = over >= fade;
	preview.style.left = `${left}px`;
	preview.style.top = `${(above ? over : under) - page.top}px`;
	/* It grows from the link. */
	preview.style.transformOrigin = `${middle - left}px ${above ? "100%" : "0%"}`;
	preview.dataset.open = "";
	shown = preview;
}

/* A finger doesn't hover: its tap follows the link. */
document.addEventListener("pointerover", (event) => {
	const link = event.pointerType === "touch" ? null : linkAt(event.target);
	if (link) show(link, event.clientY);
});
document.addEventListener("pointerout", (event) => {
	const link = linkAt(event.target);
	if (link && linkAt(event.relatedTarget) !== link) hide();
});
document.addEventListener("focusin", (event) => {
	const link = linkAt(event.target);
	if (link?.matches(":focus-visible")) show(link);
});
document.addEventListener("focusout", (event) => {
	if (linkAt(event.target)) hide();
});
/* Out of the way on request, and on the way to the project. */
document.addEventListener("keydown", (event) => {
	if (event.key === "Escape") hide();
});
document.addEventListener("click", hide);

/* A module, so its names are its own. */
export {};
