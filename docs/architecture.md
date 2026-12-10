# How the site runs

A static Astro site, served by a Cloudflare Worker. This is how a page gets to
the screen and what keeps running once it's there. For how it looks, see
[design.md](design.md).

## Where things are

```
astro.config.mjs        prefetch on hover, Geist through the Fonts API, MDX, sitemap
src/
  layouts/Base.astro    every page's <head>, the side, the field, the load gate, the router hooks
  styles/global.css     the tokens and every component (see docs/design.md)
  scripts/
    field.js            the background field; inlined into <body>, plain JS, no imports
    buttons.ts          the buttons' pressed state, and the side's current section
    previews.ts         a project's picture by its link on the homepage, under the pointer
    finale.ts           the hunt's end: its button, and the screen it opens, built out of characters
  components/
    ProjectList.astro   the projects page's rows, each with its thumbnail
    ProjectThumb.astro  a project's picture, in those rows and over the homepage's links
    PostList.astro      the writing page's rows
    Pager.astro         previous and next, at a project's or post's foot
    Shot.astro          a screenshot or recording, with its caption
    pages/              each page's body: Home, ProjectsIndex, ProjectPage, ...
  content/              the homepage's story (home.mdx), and the projects and the writing, as MDX (schema in src/content.config.ts)
  data/                 site metadata, queries and ordering (projects.ts, writing.ts)
  assets/projects/      screenshots and recordings (see the README there)
  pages/                routes: /, /projects/, /projects/[slug]/, /writing/..., 404, rss.xml
worker/index.js         www → apex and /experience/ → / redirects, byte ranges for .mp4, immutable caching of /_astro/
scripts/worker.test.mjs the worker's tests (node --test scripts/*.test.mjs)
scripts/card.mjs        the site's card, src/assets/og.png, drawn from the site's own name, colors and field
```

Every push to `main` deploys, through Cloudflare Workers Builds. Nothing in
the repo shows it.

## How a page is found and shared

`Base.astro` writes every page's `<head>` for search engines and for the
sites a link is shared on, from the page's props and `src/data/site.ts`:

- The title, the description, a canonical link, and the sitemap and feed.
- A card, the picture a shared link shows: the page's `image` prop, cropped
  to 1200×630 and written as a JPEG. A project passes its thumbnail (its own
  card, or else its cover), the same picture as its row on the projects page.
  Every other page shows the site's card, `src/assets/og.png`, made by
  `node scripts/card.mjs`.
- Structured data (JSON-LD): me as a `Person` (what I do, what I work on,
  where I studied and live, my profiles), the site, the page with its
  breadcrumbs (the homepage, the page's section, the page), and the page's
  own thing, passed as `structuredData`: a project as a `CreativeWork`, a
  post as a `BlogPosting`. Base gives it the card as its `image`.

A `noindex` page (the 404) has no canonical link and no structured data.

## A page arrives whole

**Nothing loads lazily.** Every page holds its content until its fonts, its
images, its recordings' posters and the recordings themselves have all loaded,
then fades in once. However large the files are, the page waits for them, so
keep media small (see `src/assets/projects/README.md`).

- An inline script at the top of `<head>` in `Base.astro` sets
  `data-loading` on `<html>` before the first paint, and drops it when
  everything is in. `global.css` holds the content's fade-in paused while the
  attribute is there.
- An image is in once it has decoded (or failed). A recording is in at
  `suspend`, which with `preload="auto"` comes after the last byte, or on an
  error. These are events: nothing polls.
- The side and the field don't wait: they show from the first paint.
- With JavaScript off, the attribute is never set, and the page renders as
  normal.

Don't add `loading="lazy"`, `IntersectionObserver`-driven loading, or
skeletons. Images are `loading="eager"`, and recordings are `preload="auto"`.

## Between pages

Astro's `<ClientRouter />` handles navigation, with a link prefetched when the
pointer rests on it.

- **The next page loads whole before it's swapped in.** In
  `astro:before-preparation`, `Base.astro` wraps the router's loader: it
  warms the next page's images (the `<source>` that matches the theme, inside
  a `<picture>`) and copies its videos into this document to load. In
  `astro:before-swap`, the loaded copies replace the incoming videos.
- **Only the content cross-fades.** `<main>` is the `content` view transition.
  Just before the swap, the old one is renamed `content-out`, so the two fade
  where they stand instead of sliding between scroll positions. The root is
  taken out (`view-transition-name: none`), and the incoming page is marked
  `data-navigated` so it skips its own fade-in.
- On narrow screens the side heads the page, and a navigation can move it. It
  then cross-fades too (`side-out` and `side-in`). A page with its own `h1`
  opens just past the side, at its content.

### Persisted elements

These keep their DOM node, and everything in it, across navigations
(`transition:persist`):

| Element                            | Why                                                                         |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `canvas.field`                     | the field never redraws or flickers between pages                           |
| `canvas.edges.top`, `.bottom`      | the edge fades keep their copy of the field                                 |
| `nav.tabs`                         | the clicked section's border draws on while the page changes                |
| `.tint.top`, `.bottom`             | Safari's bar colors never change                                            |
| `.hunt-end`, `.finale`             | the hunt goes on across pages, so its end does too                          |

A persisted element is not re-rendered. Anything on it that depends on the
page, like the tabs' `aria-current`, has to be set by script on navigation
(`buttons.ts`). A script that sets up a persisted element must expect to be run
again on the next page and do nothing (`field.js` checks
`canvas.dataset.running`).

## Scripts

| Script                     | Loaded                                         | Runs                                                                 |
| -------------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| load gate and router hooks | inline in `Base.astro`'s `<head>`              | once per full load; listens to the router's events after that        |
| `field.js`                 | inlined after `canvas.field` (`?raw`, `set:html`) | before the first paint, once per full load                           |
| `buttons.ts`, `previews.ts`, `finale.ts` | bundled module, imported in `Base.astro` | once per full load; listens to the router's events after that        |

Module scripts don't run again on client-side navigations. Anything that needs
to happen per page listens to `astro:before-preparation`,
`astro:before-swap` or `astro:after-swap`.

**React to events, never poll.** Wait on the event that says the thing has
happened: `load`, `decode()`, `suspend`, `DOMContentLoaded`, the router's
events, `matchMedia` changes, `visibilitychange`. A timer is acceptable only
for a deadline or a cadence that has no event, with a comment saying why. The
site has one: `buttons.ts` holds a pressed border long enough to finish
(800ms).

## The hunt's end

`field.js` and `finale.ts` share the floor through the field's canvas, since
the field's script is inlined and can't be imported:

- When the last hint is found, `field.js` dispatches `hunt:end` on the canvas,
  with where the button goes (over astra, the hint's last word), and keeps it
  on the canvas as `canvas.huntEnd` for a script that wasn't listening yet.
  It does it again after every layout, since the corner moves. It keeps the
  find in `localStorage` (`hunt`), and on a later load starts the hunt at its
  end.
- `canvas.floor()` gives the floor as it is: its grid, every cell's
  character and its glow. `canvas.hush(true)` takes the field back to paper
  and stops it following the pointer while the end plays; `hush(false)`
  lets it follow the pointer again. On the way back the end hands each of
  the floor's characters back as it lands, `canvas.glow(cells, level)`, and
  the field fades them as it fades the pointer's trail. The end draws a
  landed character one frame more and the field draws it from the next, so
  there's never a frame with neither.

`finale.ts` puts the button over astra. Pressed, it reads every letter on screen (each one's place, font
and color, through a `Range`) and every cell of the floor, draws them on a
canvas over everything exactly as they are, and in that same frame hides the
page (`:root[data-finale]`) and shows the new screen, laid out but unseen
(`[data-build]`). Then it plays the motion: Tahara's intro, ported to a 2D
canvas, glyphs copied from an atlas so thousands of characters draw at 60fps.
The page's letters pour into the new screen's letters, and the floor into its
frame, whose line the canvas draws until the CSS border takes over. Back
plays it the other way, from the new screen's letters and frame to the page's
letters and the whole floor. A navigation, or a new size, ends it at once.

## Phones

- The side heads the page and scrolls away with it. Back to top (`.to-top`) only
  shows there.
- Tap targets in the side, the pager and the CTA rows grow to about 44px
  without taking more room (`pointer: coarse` in `global.css`).
- A passive `touchstart` listener makes Safari apply `:active` to a button
  under a finger at all.
- A button shows a tap at once, its full border, from the click
  (`data-pressed`), and never grows its corners: there's no hover to stand
  for (see the button in design.md).
- Safari 26 ignores `theme-color` and paints its bars from fixed elements at
  the screen's edges: the `.tint` strips.
- The page runs under the notch in landscape (`viewport-fit=cover`), and
  `.wrap` keeps the text clear of it.
- Touch scrolling is native, with its spring. Don't add
  `overscroll-behavior: none`.
