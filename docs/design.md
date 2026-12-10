# The design system

Everything the site looks like is decided by the tokens at the top of
`src/styles/global.css`, in `:root`. Components use those tokens and nothing
else: no color, font size or space of their own. When something new seems to
need a value that isn't there, it is one of the values that are. Pick the one
whose job it shares, and don't add a token for one case.

The rest of `global.css` is the components, one commented section each. There
are no other stylesheets. `Shot.astro` has the one scoped `<style>`, and it uses
the same tokens.

## Color

| Token           | Light                     | Dark      | For                                                                      |
| --------------- | ------------------------- | --------- | ------------------------------------------------------------------------ |
| `--paper`       | `#ffffff`                 | `#1f1e1c` | the page's background, set on `<html>`                                   |
| `--ink`         | `#0b0b0c`                 | `#ecebe8` | all text you read                                                        |
| `--muted`       | `#6b6b73`                 | `#8f8b85` | what's about the text: dates, captions, labels, lines under a title     |
| `--rule`        | `#e7e7ea`                 | `#363431` | hairlines, quote bars, badge borders                                     |
| `--wash`        | `#f6f6f7`                 | `#282725` | the faint fill behind frames, thumbnails and code                        |
| `--edge`        | `rgba(0,0,0,.08)`         | `rgba(255,255,255,.07)` | the inset hairline round a screenshot                      |
| `--field-glow`  | `#92b6f0`                 | same      | the background field's characters at their brightest, under the pointer |
| `--accent`      | `#d1dff6`                 | same      | focus rings and selected text                                            |
| `--accent-line` | `#92b6f0`                 | `#d1dff6` | lines drawn in the accent: the buttons' borders                          |
| `--on-accent`   | `#0b0b0c`                 | same      | text on the accent (selection)                                           |

- **The accent is one soft blue, `#d1dff6`, in both themes.** The palette
  around it, lightest to deepest, is `#d1dff6 #c2d6f6 #b2cbf2 #a0bff0 #92b6f0`.
  On white a one-pixel line in `#d1dff6` disappears, so lines take the
  deepest step by day (`--accent-line`). Fills and the focus ring stay
  `#d1dff6`. Use only steps from this palette.
- Dark mode is the warm gray of a macOS window at night, `#1f1e1c`, and
  the text, hairlines and fills on it are warmed to match. It is a gray,
  not a hue: the only color is still the accent. Each surface is one step
  up from the one behind it: paper, then wash, then rule.
- The field glows in the same deepest blue in both themes, `#92b6f0`.
- The two `theme-color` metas in `Base.astro` repeat `--paper`. Change them
  together.
- No other colors. In particular, nothing is greyed out to rank it below
  something else, and nothing changes color on hover. Rank comes from
  `--ink` against `--muted` and from space.

## Type

Geist, through Astro's Fonts API (`astro.config.mjs`), as `--sans`. Code is
in the system's monospace, `--mono`. The font has `display: block`: text waits
for Geist rather than showing in a fallback, so nothing changes face.

**Four sizes, and no others. This is a rule.**

| Token          | Size   | Line height          | For                                                                    |
| -------------- | ------ | -------------------- | ---------------------------------------------------------------------- |
| `--text-name`  | 21px   | `--line` (26px)      | my name in the side, and a project's or a post's title (`.headline`)   |
| `--text-body`  | 15.3px | `--line` (26px)      | everything you read: copy, titles, headings, links, buttons            |
| `--text-small` | 13px   | `--line-small` (20px)| what's about the text: dates, captions, detail labels, code, key caps  |
| `--text-field` | 11px   | (canvas)             | the background field's characters, never read                          |

From 1200px wide every size here, and the lines, the gutter, the radii and
the page's width, is a tenth bigger (23.1px, 16.83px, 14.3px and 12.1px on
lines of 28.6px and 22px), as the site looks at 110% zoom. The spaces count
in lines, so they grow with them.

- So three sizes you read, and one you don't.
- The line height is the distance between the lines of one paragraph, and
  nothing else: every box is trimmed to its text (see Space), so a line
  height never adds space above or below a box. Small text runs on its own,
  tighter line, which only shows when it wraps (a caption, code).
- Headings have no size or weight of their own. An `h1`, `h2` or `h3` is body
  text set apart by the space around it. The one exception is a project's or
  a post's title, `.headline`, in the name's size.
- Two weights besides regular: the name in the side at 600, and links (`.btn`,
  or the title inside `.btn.block`) at 500 so every link reads as one without
  an underline. Nothing else is bold (`strong` and `b` inherit), not even the
  titles in the name's size.
- The name and a project's or a post's title are the only text bigger than
  the body.
- Hierarchy comes from color (`--ink` over `--muted`) and from space, never
  from size. The name and those titles are the only exception.

To check a page, paste this in the browser console. It lists every size and
line height that text is set in, and should print at most the rows above:

```js
const seen = new Map();
for (const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); w.nextNode(); ) {
	const el = w.currentNode.parentElement;
	if (!w.currentNode.textContent.trim() || el.closest(".sr-only, .astro-code")) continue;
	const s = getComputedStyle(el);
	const key = `${s.fontSize} / ${s.lineHeight}`;
	seen.set(key, [...(seen.get(key) ?? []), el.localName]);
}
console.table([...seen].map(([k, v]) => ({ size: k, used: [...new Set(v)].join(" ") })));
```

## Space

**Space is measured as you see it**: from the baseline of the text above (or
a picture's bottom edge) to the top of the capitals below (or a picture's top
edge). Every box is trimmed to its text, `text-box: trim-both cap alphabetic`
on `*` in `global.css`, so a gap of 20px is 20px between what's drawn, whatever
the sizes on either side. Measure it that way too: in a screenshot, from a
baseline to the capitals under it.

The exceptions to the trim are boxes drawn round their text: the `kbd` and
inline `code` badges and the placeholder label. A button is trimmed, and its
padding gives it a line's height back (see the button).

**One size for each relation between two things, five in all, and nothing in
between:**

| Kind      | Token               | Size, as you see it          | Between                                                                                         |
| --------- | ------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Line      | `--space-line`      | a line less a capital, 15px  | the lines of one thing: a paragraph's lines (its line height), and lines set as boxes of their own: a project's details, the pager's label and title, a post's date under its description on phones |
| Under     | `--space-under`     | half a paragraph, 20.5px     | a title or a picture and what's under it: my name and what I do, a page's title and its description or date, a row's title and its summary, a picture and its caption |
| Paragraph | `--space-paragraph` | a blank line, 41px           | the items of anything: paragraphs, a list's rows and entries, the side's groups (its two rows of links among them), a heading and its text |
| Block     | `--space-block`     | two blank lines, 67px        | the blocks of an entry: lede, cover, text, details; a heading or picture inside the text        |
| Section   | `--space-section`   | four blank lines, 119px (three, 93px, on phones) | sections: the content under a page's title, the details, the pager, Back to top |

- A blank line leaves the next baseline whole lines below the last, so the
  paragraph, the block and the section keep the text on one grid of 26px
  lines: each is so many lines less a capital (`1cap`, the body's).
- Under is exactly half a paragraph, so a description is plainly closer to its
  title than the next thing is, and plainly not just its next line.

Horizontal space:

| Token            | Size                  | Between                                                         |
| ---------------- | --------------------- | --------------------------------------------------------------- |
| `--space-inline` | 1 line                | things side by side: links in a row, a list's columns           |
| `--space-column` | 2 lines               | either side of the hairline between the side and the page       |
| `--gutter`       | 22px (18px on phones) | the page's margin from the screen's edge                        |

Derived, not chosen: `--col` is a list's first column, a third of the page, so
every two-column list (projects, details) starts its second column
on the same line. `--corner` is the page's margin above its first line and
below its last. `--page-width` is the page's width, margins included (936px,
1134px where the side stands beside the page, 1247.4px from 1200px): `.wrap` is that wide, and the
field reads it to find the text column. `--top`, on wide screens, centers the
side: its height is five lines and about two capitals (the sum is in the CSS).

How to apply it:

- **The container sets the spacing, with `gap`. Children have no margins.**
  `.side`, `.who`, `.title`, `.rows`, `.keys`, `.section`, `.entry`, `.prose`,
  `.shot` and `.pager` are flex or grid columns with one of the five gaps.
  Because boxes are trimmed, two boxes with no gap between them touch, letters
  to letters: lines of one thing set as separate boxes need `--space-line`.
- There is one exception, and it's documented in the CSS. Inside `.prose`, whose
  gap is a paragraph, an `h2` or an inline `.shot` needs a block above it, so
  it takes the difference (`--space-block - --space-paragraph`) as a margin.
- Never a value in px for vertical space, and never a sixth kind. If two
  things look too close or too far apart, they belong to a different kind, so
  change which one they use. Add a kind only when a whole family of things
  fits none of these, and add it here and in `:root` together.

## Shape and motion

- `--radius` (10px, 7px on phones) for frames and code blocks.
  `--radius-small` (5px) for thumbnails, badges and the focus ring.
- One curve, `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`), and these
  durations: a button's arms 300ms, its full border 550ms, a page fading in
  400ms, the old page fading out 250ms, a homepage picture coming and going
  300ms, with its link's corners.
- Reduced motion turns off every fade and the button transitions (the
  borders still show, at once), and the field's trail (characters show only
  right under the pointer).
- Under a finger the button transitions are off too, since there's no hover
  for growing corners to stand for (see the button).

## Components

All in `global.css`, in this order.

### The button: `.btn`

Every link is a `.btn`: the side's sections and profiles, a project's links,
the pager, Back to top, every row of a list, table names that link, and every
link in running text. The links in the writing and the projects are made
buttons as they're written out (`linksAreButtons` in `astro.config.mjs`); a
link written by hand in a component needs `class="btn"`. A button has no
underline and no color or background of its own; it's set a little heavier
(500) so every link reads as one without an underline. The exceptions are the
name in the side (`.name .btn`, which keeps 600), the hidden `button.hunt-end`
over the field (400), and `.btn.block` list rows, where only the row's title
takes 500 while the summary, description and date stay regular.

| State                                    | Looks like                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| rest                                     | just its text                                                                                             |
| hover (fine pointers), keyboard focus    | the top-left and bottom-right corners grow `--arm` along both their edges, 300ms ease-out                 |
| pressed (`:active`, then `data-pressed`) | the corners carry on round the box to a full border, 550ms ease-out                                       |
| current (`aria-current`)                 | a full border                                                                                             |
| leaving any of these                     | the corners draw back in, 300ms                                                                           |

- The border is `--accent-line`, one pixel.
- `--arm` grows with the button: 6% of its width, and never under 0.6em. A
  button that's a word or two gets 0.6em (about 9px), and a project's row
  about 44px.
- Each corner is a pseudo-element square with a border on two sides. It
  grows in width, `aspect-ratio: 1` gives it the same height, and the button's
  `overflow: clip` cuts it at the box. So both arms stay the same length
  until the side arm reaches the box's far edge, and from there the top (or
  bottom) arm carries on alone to the far corner. Don't cap the square with
  `max-height` instead: in Safari, for a button that's a flex item (the side's
  sections, the profiles, the pager), that cuts its width to the height too,
  and the border never gets past a corner.
- The box is as big as its text plus `--pad` either side and `--pad-block`
  above and below, and a negative margin takes the padding back, so a
  button's text lines up with the text around it and takes no more room.
  Its text is trimmed to its capitals like everything else, so `--pad-block`
  is half of what's left of a line, which makes the box a line tall and
  centered on the capitals. `.btn.block` (list rows) pads 10px all round
  the same way, round its trimmed picture and text. Under a finger the
  side's, the pager's and Back to top's buttons pad 9px more above and
  below, for a target about 44px tall.
- A click is quicker than the border, so `src/scripts/buttons.ts` keeps
  `data-pressed` on for 800ms.
- **Under a finger (`hover: none`) nothing looks like a hover: the corners
  never grow.** A tap shows the full border at once and drops it at once,
  and only a tap that lands shows it (`data-pressed`, set on the click).
  `:active` comes on as soon as a finger lands, to scroll too, so there it
  shows nothing, or every button the page is scrolled by would flash.
- `aria-current="page"` marks the button for the page you're on (all but
  the name, which leads home: a whole border round it would frame it), and
  `aria-current="true"` the section the page belongs to (a project lights
  Projects). `Base.astro` renders it. Because the side's sections are
  persisted across navigations, `buttons.ts` sets it again on every
  navigation: as soon as you click, so the new border draws while the page
  changes, and after the swap.

### The side

- `.side`: my name and what I do (`.who`), then its links (`.tabs`), a
  paragraph apart. It's one set width (`--side-width`, 18.25em, and never
  wider than the screen), wider than any of its lines so the links have room
  to spread, on every screen: beside the page, and over it on narrower
  screens.
- The links are one grid, two rows of three, a paragraph apart: the site's
  sections and my email, then my profiles. The columns are as wide as their
  links, the first level with the side's left edge and the last ending at its
  right, and each link starts right under the one above it.

### Text groups

- `.title`: a title with what's under it a space under it (`--space-under`),
  as one group. The first child is ink, and the rest are muted. Used for a
  page's title and description, and for each list row.
- `.headline`: a project's or a post's title, in `--text-name` but the
  body's weight.
- `.who`: the side's name and what I do, both in ink. The name is a space
  (`--space-under`) above what I do, as a title is above its description,
  so it's half as far from it as it is from the sections.
- `.meta`: small and muted. Dates and labels.

### Lists

- `.rows`: a list of rows a paragraph apart, each row a `.btn.block`.
- `.parts`: a list in named parts, a block apart, each a label (`h2.meta`)
  a paragraph over its rows: the projects page's groups.
- `.project`: a project row, with its thumbnail (`.thumb`, shaped like an OG
  card, 1200:630) in the first column and its name over its summary in the
  second. The name's capitals line up with the thumbnail's top edge.
- `.post`: a post row, with its title over its description and the date at
  the end (on phones, a line under the description).
- `.keys`: a project's details in two columns, a name and what it stands
  for: one table with a fact to a line, a line apart, and the names as small
  labels on the baseline of what they name.

### Pages

- `.section`: a part of a page, a section below what came before.
- `.entry`: a project's or post's content under its title, as a column of
  blocks a block apart.
- `.prose`: running text, a paragraph between each of its blocks. MDX content
  goes in here, and so do inline `<Shot>`s and `## headings`.
- The homepage is a `.prose` and nothing else: paragraphs that lead into one
  another, with no list, title or bigger line. The words are in
  `src/content/home.mdx`, told in the first person to someone who might hire
  me, in under 250 words, plainly, as I'd say it out loud: a part of my
  story to a paragraph, with long and short sentences mixed. My work
  comes first, the latest at the top, then what I make for myself, how far
  I've come, and a little about me. It shows that I care about the details
  instead of saying so. Where I've worked is part of it, not a
  page of its own.
- Beside the side (from 990px), the homepage's story is centered top to
  bottom, as the side is, so it's all on the screen at once. Every other page
  starts level with the side. On a screen too short for it, it starts two
  lines from the top, where the edge's fade ends, and scrolls.
- `.preview`: a project's picture over its link in the story, while the
  pointer or the keys' focus is on the link (`src/scripts/previews.ts`). The
  same picture as its row on the projects page (`ProjectThumb.astro`), and as
  wide, on a card of paper with a button's whole border round it, square like
  one, and drawn from its two corners as a pressed button's is. It sits three
  quarters of a line from the link's middle, so it hides the next line whole
  instead of cutting through it, and goes under the link where there's no room
  above. A new project link in `home.mdx` gets one by itself. Without a pointer that hovers there are
  none, and their pictures aren't downloaded.
- A project's post is told like the homepage: in the first person, plainly,
  starting from the problem or the wish behind it, then what it does for
  someone, and only then how it's built. Figures stay exact.
- `.shot`, `.frame`, `figcaption`: a screenshot or recording, with its caption
  a space under it (`src/components/Shot.astro`).
- `.cta`: a row of buttons, a line apart when it wraps. `.pager`: previous
  and next, each a label a line over its title. `.to-top`: the way back up
  where the side scrolls away.
- On narrower screens (`max-width: 989px`), the side heads the page, a block
  above it, with no line between them. There, `main:has(h1)` takes a
  `min-height` of `calc(100dvh + 1px)` so short sub-pages, like a brief post, can
  scroll cleanly past `.side` on arrival without clamping halfway through it.

## The field

The background is a field of monospace characters on a `<canvas>`, drawn by
`src/scripts/field.js`, that only the pointer shows. At rest it's plain paper.
It must never get in the way of reading.

- **It's a floor of characters round the page.** Every cell holds one,
  except in an ellipse over the middle of the screen, inset from every edge
  by 6% of the screen's shorter side (`PAD`), which holds none. It's squared
  off a little toward the corners (`POWER`), so it clears the homepage's
  centered story, which has corners where an ellipse doesn't. The floor comes
  in over its outer part (from `EASE` of its radius), so it has no hard edge.
  On a phone, where the text fills the width, the ellipse is never narrower than the text column (`--page-width` less
  `--gutter`).
- **Only the pointer shows it.** At rest every character is the paper's
  color, so nothing is drawn. Under a mouse or a pen, the characters within
  110px come up toward `--field-glow`, fully near the centre, and fade back
  as the pointer moves on, leaving a short trail. The glow is the palette's
  deepest blue in both themes, so what the pointer uncovers can be read. A finger is
  scrolling, so on a phone the field never shows.
- The characters are symbols, `0` and `1`, `x y z` and brackets, with a
  whole word every 90 cells or so (words from working with models and from
  how a product feels, the names of the projects, and the Latin and Greek
  I live by: eudaimonia, memento mori, amor fati, eleutheria, gnothi seauton…),
  set off by a space either side.
- **Things are hidden in it**, each in a clearing of its own where the floor
  is whole, so it reads as one when the pointer uncovers it. New ones are
  picked on every load:
  - two of Seneca's lines, from `src/data/quotes.ts` (the ones of 80
    characters or less), which `Base.astro` hands over on the canvas as
    `data-quotes`;
  - three formulas, from `FORMULA_LIST`: from AI (attention, softmax,
    gradient descent, KL, LoRA…) and from interface design (Fitts's and
    Hick's laws, the site's ease, a frame at 60Hz, contrast);
  - a hunt: a hint somewhere says to go to the top left corner, and each
    corner, once the pointer reaches it, says where to go next, round all
    four (`HUNT`). A corner only answers once the hint that sends you there
    has been found, half its letters lit (`FOUND`, `LIT`), so no step shows
    before the ones before it, however the pointer wanders. The corners are
    kept clear of everything else for it. The last hint's last word is the
    way to its end (see below).
- The knobs are the constants at the top of `field.js`: `GLYPHS`,
  `WORD_LIST`, `WORDS`, `PAD`, `POWER`, `EASE`, `QUOTES`, `FORMULAS`,
  `FORMULA_LIST`, `HUNT`, `FOUND`, `LIT`, `REACH` and `COOL`. Keep the colors in the tokens,
  not in the script, which reads them.
- **Keep it quiet.** Before you raise `--field-glow` or the reach, or let
  the floor into the ellipse, move the pointer over a long post in both
  themes.
- It costs nothing at rest. Only the cells the pointer warms are drawn,
  frames run only while their warmth fades, and with nothing moving,
  nothing runs.

## The hunt's end

The one place where something on the site is built out of characters, from
`src/scripts/finale.ts`, after Tahara's intro. Its rule is Tahara's: **build,
never fade.** Things appear by being built from characters that travel to
them, and go by coming apart into characters that travel away.

- The last hint, "every corner. per aspera ad astra.", ends on its button:
  the word **astra** (`.hunt-end`), a button over the field's own letters,
  with none of its own. It shows only as the field does, under the pointer,
  and grows a button's corners there. From the keys it shows its word in the
  glow. Without a pointer that hovers there's no field to find it in, so it
  isn't there.
- Finding it is kept in the browser (`localStorage`), so on a later visit the
  hunt starts at its end, the button already there.
- Pressed, every character on the screen leaves as it is, in a wave from the
  button: the page's letters, in their own colors, and the whole floor. They
  pour into a new screen (`.finale`): the page's letters into its text,
  letter by letter in reading order, and the floor into a frame round the
  screen, a button's whole border (`--accent-line`) a margin (`--gutter`) in
  from its edges. Each letter appears under its characters once they've all
  landed, and they melt into it. The frame draws from two opposite corners
  round to the other two, as a button's border does, the characters landing
  just ahead of the line; once it's closed the border takes over on the
  same pixels.
- The screen is a title and what's under it, then a row of buttons, Email
  and Back, an entry's blocks apart.
- Back plays it the other way: the frame draws back into its corners, its
  characters leaving as it uncovers them, the screen comes apart, and the
  page is built again from its characters, with the whole floor built back
  as it was.
- Pictures on the page fade, the one thing that does: they aren't characters.
  It's the picture's own frame that fades, corners and hairline included. On
  the way out they go at once. On the way back each comes in slowly, one after
  another, while the text beside it is built, so none of them flashes.
- Any key, wheel or press while it plays plays the rest four times as fast.
  Under reduced motion nothing travels: each screen is there at once.
- `button.btn` is a link's button in a `<button>`: it takes nothing of its
  own from the browser.

## Scrolling

The page scrolls as the browser and the system do it, with nothing on top, and
Back to top jumps there. Don't add smooth scrolling, or
`overscroll-behavior: none` (it takes away the native spring at the ends).
