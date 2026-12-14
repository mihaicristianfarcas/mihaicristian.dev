// A project's pictures, opened over the page at the one clicked.
//
// Without this file every picture is a plain link to its full-size image. With it:
//   - every picture is fetched once the page has loaded, and a project's are decoded as soon as
//     the pointer or focus reaches it, so the viewer never opens on a picture still arriving
//   - on a touchscreen, where nothing hovers, the project held at the middle of the window is
//     marked .near, and its pictures rise (and its title lights up) as they would under the mouse
//   - a click opens the project's one viewer at that picture
//   - the arrows (on screen, or the arrow keys) move between pictures, and round the ends the
//     way they're going: past the last, the first comes in from the right, like any next one
//   - on a touchscreen, where there are no arrows, a sideways swipe does the same: the pictures
//     follow the finger, and let go far or fast enough the next one comes, or they spring back
//   - Tab goes round the viewer's buttons and never leaves it for the browser's own bar
//   - close, Esc or a click outside fades it out first, then closes it, in every browser
//     (CSS alone can't keep a closing <dialog> on screen in Safari and Firefox)
// The look and every animation stay in style.css; this only moves state around.

(() => {
  // a little over --zoom-close (260ms), in case transitionend never comes (reduced motion, hidden tab)
  const CLOSE_FALLBACK_MS = 360;
  // the same for --zoom-slide (420ms), the slide round an end
  const WRAP_FALLBACK_MS = 520;
  // a finger has to go this far sideways (px), and more sideways than down, before it's a swipe
  const SWIPE_START = 8;
  // let go past this share of the window's width, or quicker than this (px/ms), and it goes on
  const SWIPE_DISTANCE = 0.2;
  const SWIPE_SPEED = 0.4;
  // the tap a swipe ends in isn't one: it would put the viewer away
  const SWIPE_CLICK_MS = 400;

  // style.css hands keyboard focus over to .focused below once this has run
  document.documentElement.classList.add("js");

  // the thumbnails and the full pictures are lazy in the HTML, so a visit without this file only
  // downloads what it shows. with it, they all come right after the page itself, thumbnails first
  const fetchAll = () => {
    for (const img of document.querySelectorAll(".peek img, .zoom img")) img.loading = "eager";
  };
  if (document.readyState === "complete") fetchAll();
  else addEventListener("load", fetchAll, { once: true });

  // the viewer that's open, and how to move around it; at most one at a time
  let current = null;

  // each project with pictures, and how to get them decoding ahead of a tap
  const decoders = new Map();

  for (const project of document.querySelectorAll(".project")) {
    const dialog = project.querySelector("dialog.zoom");
    if (!dialog) continue;

    // keep the pictures up while keyboard focus moves around inside the project (title, pictures,
    // links, viewer); let them down only once it leaves. moving from one element to the next has
    // an instant with neither focused, and a CSS-only rule restarts the rise there
    project.addEventListener("focusin", (e) => {
      if (e.target.matches(":focus-visible")) project.classList.add("focused");
    });
    project.addEventListener("focusout", (e) => {
      if (!project.contains(e.relatedTarget)) project.classList.remove("focused");
    });

    const links = [...project.querySelectorAll(".peek > a")];
    const slides = [...dialog.querySelectorAll(".slide")];
    const pictures = slides.map((slide) => slide.querySelector("img"));
    const count = dialog.querySelector(".count");
    const prev = dialog.querySelector(".prev");
    const next = dialog.querySelector(".next");
    const closeButton = dialog.querySelector(".zoom-close");
    const track = dialog.querySelector(".track");
    // Tab's order: the arrows, then close (where the viewer starts), then round again
    const controls = [prev, next, closeButton];
    const total = slides.length;
    let at = 0;
    let opening = false;

    // resolves once every picture is decoded and ready to paint (or has failed, and its thumbnail
    // stands in). cheap to ask again: a decoded picture resolves at once
    const ready = () =>
      Promise.all(
        pictures.map((img) => {
          img.loading = "eager";
          return img.decode().catch(() => {});
        }),
      );

    // a pointer heading for the pictures, or focus reaching them, gets them decoding before the click
    project.addEventListener("pointerenter", ready);
    project.addEventListener("focusin", ready);
    decoders.set(project, ready);

    // where the track is put without sliding there
    const jump = (pos) => {
      dialog.classList.add("instant");
      dialog.style.setProperty("--at", pos);
      track.getBoundingClientRect(); // commits the jump before the slide comes back
      dialog.classList.remove("instant");
    };

    // a slide round an end still under way: undone at once by what comes next, or once it's there
    let wrap = null;
    const settle = () => {
      if (!wrap) return;
      const { slide, timer, onEnd } = wrap;
      wrap = null;
      clearTimeout(timer);
      track.removeEventListener("transitionend", onEnd);
      // the picture goes back to its place and the track with it, in the same frame: nothing moves
      slide.style.transform = "";
      jump(at);
    };

    // pos is where the track goes: -1 and total are the ends' far sides, where the picture at the
    // other end stands in for the slide over (it's moved there just for it)
    const show = (i, pos = i) => {
      settle();
      at = (i + total) % total;
      if (pos !== at) {
        const slide = slides[at];
        slide.style.transform = `translate3d(${(pos - at) * 100}%, 0, 0)`;
        const onEnd = (e) => {
          if (e.target === track && e.propertyName === "transform") settle();
        };
        track.addEventListener("transitionend", onEnd);
        wrap = { slide, onEnd, timer: setTimeout(settle, WRAP_FALLBACK_MS) };
      }
      dialog.style.setProperty("--at", pos);
      count.textContent = `${at + 1} / ${total}`;
      // only the current picture and its caption are there for screen readers
      slides.forEach((slide, k) => {
        slide.inert = k !== at;
      });
      // with no slide (reduced motion), there's nothing to wait for
      if (wrap && getComputedStyle(track).transitionDuration === "0s") settle();
    };

    const close = () => {
      if (!dialog.open || dialog.classList.contains("closing")) return;
      dialog.classList.add("closing");
      let timer;
      const done = () => {
        clearTimeout(timer);
        dialog.removeEventListener("transitionend", onEnd);
        dialog.close();
        dialog.classList.remove("closing");
      };
      const onEnd = (e) => {
        if (e.target === dialog && e.propertyName === "opacity") done();
      };
      dialog.addEventListener("transitionend", onEnd);
      timer = setTimeout(done, CLOSE_FALLBACK_MS);
    };

    const viewer = {
      dialog,
      prev: () => show(at - 1, at - 1),
      next: () => show(at + 1, at + 1),
      // Tab and Shift-Tab step through the buttons and wrap at either end, like the rest of the
      // page does in a loop; from anywhere else (the page itself, after the browser's bar) they
      // come back in at the first or the last
      tab: (back) => {
        // the arrows aren't there on a touchscreen
        const shown = controls.filter((c) => c.checkVisibility?.() ?? true);
        const k = shown.indexOf(document.activeElement);
        const to = k === -1 ? (back ? shown.length - 1 : 0) : k + (back ? -1 : 1);
        shown[(to + shown.length) % shown.length]?.focus();
      },
      // focus that came back to the page without landing on a button goes to close, where it started
      refocus: () => {
        if (!controls.includes(document.activeElement)) closeButton.focus();
      },
    };

    // a swipe: where and when it started, how far it's come, and whether it's a swipe yet
    let swipe = null;
    let swipedAt = 0;
    // the picture round an end, moved in beside this one for a swipe toward it
    let beside = null;

    // round an end, the picture coming in has to be moved to the side the finger's pulling from,
    // just as show() moves it for a slide round the end
    const putBeside = (dir) => {
      const k = dir > 0 && at === total - 1 ? 0 : dir < 0 && at === 0 ? total - 1 : -1;
      const slide = slides[k] ?? null;
      if (slide === beside) return;
      if (beside) beside.style.transform = "";
      beside = slide;
      if (beside) beside.style.transform = `translate3d(${(at + dir - k) * 100}%, 0, 0)`;
    };

    const endSwipe = (go) => {
      const { dir } = swipe;
      swipe = null;
      swipedAt = performance.now();
      // the transition comes back and --drag goes in the same frame: the track slides from where
      // the finger left it
      dialog.classList.remove("dragging");
      track.style.setProperty("--drag", "0px");
      if (go) {
        // show() moves the picture round an end to just where it's already been put
        beside = null;
        if (dir > 0) viewer.next();
        else viewer.prev();
      } else putBeside(0);
    };

    dialog.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" || !e.isPrimary || total < 2) return;
      if (dialog.classList.contains("closing") || dialog.classList.contains("zoomed")) return;
      swipe = { x: e.clientX, y: e.clientY, id: e.pointerId, dx: 0, dir: 0, on: false, t: e.timeStamp };
    });

    dialog.addEventListener("pointermove", (e) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      const dx = e.clientX - swipe.x;
      const dy = e.clientY - swipe.y;
      if (!swipe.on) {
        if (Math.abs(dy) > SWIPE_START && Math.abs(dy) >= Math.abs(dx)) return (swipe = null);
        if (Math.abs(dx) <= SWIPE_START) return;
        swipe.on = true;
        // a slide round an end still under way is finished at once, so the finger moves what it sees
        settle();
        dialog.classList.add("dragging");
        dialog.setPointerCapture(e.pointerId);
      }
      // speed over the last moment, not the whole swipe: a slow pull let go with a flick still goes
      const dt = Math.max(e.timeStamp - swipe.t, 1);
      swipe.speed = (dx - swipe.dx) / dt;
      swipe.t = e.timeStamp;
      swipe.dx = dx;
      // pulling left brings the next one in from the right
      swipe.dir = dx < 0 ? 1 : -1;
      putBeside(swipe.dir);
      // on the track itself: set on the viewer, every part of it would have its style worked out again
      track.style.setProperty("--drag", `${dx}px`);
    });

    const letGo = (e) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      if (!swipe.on) return (swipe = null);
      const { dx, speed = 0 } = swipe;
      const far = Math.abs(dx) > innerWidth * SWIPE_DISTANCE;
      // a flick counts only the way the finger is still pulling
      const quick = Math.abs(speed) > SWIPE_SPEED && Math.sign(speed) === Math.sign(dx);
      endSwipe(e.type === "pointerup" && (far || quick));
    };
    dialog.addEventListener("pointerup", letGo);
    dialog.addEventListener("pointercancel", letGo);

    // the click a swipe ends on lands on close, under the pictures: it mustn't put them away
    dialog.addEventListener(
      "click",
      (e) => {
        if (performance.now() - swipedAt < SWIPE_CLICK_MS) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );

    links.forEach((link, i) => {
      link.addEventListener("click", async (e) => {
        // cmd/ctrl/shift-click still opens the image itself
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (dialog.open || opening) return;
        // open only once the pictures can paint whole: never a thumbnail sharpening into the picture
        opening = true;
        await ready();
        opening = false;
        // land on the picture clicked without sliding past the others
        dialog.classList.add("instant");
        show(i);
        dialog.showModal();
        // focus starts on close (autofocus), and Safari rings it however the viewer was opened.
        // opened by a click or a tap (a key's click has no detail), it's put there again without the
        // ring; it has to let go first, since focusing what's already focused changes nothing
        if (e.detail > 0) {
          closeButton.blur();
          closeButton.focus({ focusVisible: false });
        }
        current = viewer;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => dialog.classList.remove("instant")),
        );
      });
    });

    prev.addEventListener("click", viewer.prev);
    next.addEventListener("click", viewer.next);
    closeButton.addEventListener("click", close);

    // Esc: fade out like the close button instead of vanishing
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      close();
    });

    dialog.addEventListener("close", () => {
      if (current === viewer) current = null;
    });
  }

  // on a touchscreen, where nothing hovers, the project at the middle of the window stands in for the
  // one under the mouse. it goes up as soon as it gets there while the page moves at reading pace, so
  // a slow read down the page lifts each one in turn, and a flick past them doesn't set them all off
  const touch = matchMedia("(hover: none)");
  // where the eye is while reading, from the top of the window
  const READING_LINE = 0.5;
  // a project farther from that line than this (in windows) is too far off to count as looked at
  const REACH = 0.2;
  // faster than this (px/ms), the page is being flicked past rather than read
  const READING_SPEED = 1.2;
  // a flick that stops dead under a finger sends no slower scroll after it, and scrollend isn't
  // everywhere yet: this long after the last scroll event, the page counts as at rest
  const REST_MS = 100;
  let near = null;
  let frame = 0;
  let resting = 0;
  let lastY = scrollY;
  let lastT = performance.now();
  let speed = 0;

  const mark = (project) => {
    if (project === near) return;
    near?.classList.remove("near");
    near = project;
    if (!near) return;
    near.classList.add("near");
    decoders.get(near)?.();
  };

  // the one project nearest the reading line, counting the room its pictures rise into above it, so
  // the projects meet with no gap between them: 0 off while the line runs through it
  const pick = () => {
    if (!touch.matches) return null;
    const line = innerHeight * READING_LINE;
    let best = null;
    let bestOff = innerHeight * REACH;
    for (const project of decoders.keys()) {
      const { top, bottom } = project.getBoundingClientRect();
      const peek = project.querySelector(".peek")?.getBoundingClientRect().top ?? top;
      const off = Math.max(Math.min(top, peek) - line, line - bottom, 0);
      if (off < bestOff) {
        best = project;
        bestOff = off;
      }
    }
    return best;
  };

  const look = () => {
    frame = 0;
    // the page doesn't scroll under an open viewer, and its own project stays up
    if (current) return;
    const t = performance.now();
    // smoothed over a few frames, so one uneven frame doesn't pass for a flick
    if (t > lastT) speed = (speed + Math.abs(scrollY - lastY) / (t - lastT)) / 2;
    lastY = scrollY;
    lastT = t;
    if (speed <= READING_SPEED) mark(pick());
  };

  const rest = () => {
    speed = 0;
    frame ||= requestAnimationFrame(look);
  };

  const later = () => {
    frame ||= requestAnimationFrame(look);
    clearTimeout(resting);
    resting = setTimeout(rest, REST_MS);
  };
  addEventListener("scroll", later, { passive: true });
  addEventListener("resize", later);
  touch.addEventListener("change", later);
  // a reload or Back puts the scroll back after the page has loaded, without always firing scroll
  if (document.readyState === "complete") later();
  else addEventListener("load", later, { once: true });

  // a picture pinched bigger is the browser's to pan around: the swipe stands aside (style.css
  // gives the gestures back to it) until it's back to its own size
  const markZoomed = () => {
    const zoomed = (visualViewport?.scale ?? 1) > 1.01;
    for (const dialog of document.querySelectorAll("dialog.zoom")) {
      dialog.classList.toggle("zoomed", zoomed);
    }
  };
  visualViewport?.addEventListener("resize", markZoomed);

  // on the document, not the viewer: they still work when focus has slipped out of it to the page
  document.addEventListener("keydown", (e) => {
    if (!current || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Tab") {
      e.preventDefault();
      current.tab(e.shiftKey);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      current.prev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      current.next();
    }
  });

  // coming back from the browser's address bar, Safari can give the page focus without putting it
  // on anything. the browser settles where focus lands after this event, so look once it has
  addEventListener("focus", () => {
    if (current) setTimeout(() => current?.refocus());
  });
})();
