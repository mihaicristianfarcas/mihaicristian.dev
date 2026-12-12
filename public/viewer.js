// A project's pictures, opened over the page at the one clicked.
//
// Without this file every picture is a plain link to its full-size image. With it:
//   - a click opens the project's one viewer at that picture
//   - the arrows (on screen, or the arrow keys) move between pictures
//   - close, Esc or a click outside fades it out first, then closes it, in every browser
//     (CSS alone can't keep a closing <dialog> on screen in Safari and Firefox)
// The look and every animation stay in style.css; this only moves state around.

(() => {
  // a little over --zoom-close (260ms), in case transitionend never comes (reduced motion, hidden tab)
  const CLOSE_FALLBACK_MS = 360;

  // style.css hands keyboard focus over to .focused below once this has run
  document.documentElement.classList.add("js");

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
    const count = dialog.querySelector(".count");
    const total = slides.length;
    let at = 0;

    const show = (i) => {
      at = (i + total) % total;
      dialog.style.setProperty("--at", at);
      count.textContent = `${at + 1} / ${total}`;
      // only the current picture and its caption are there for screen readers
      slides.forEach((slide, k) => {
        slide.inert = k !== at;
      });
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

    links.forEach((link, i) => {
      link.addEventListener("click", (e) => {
        // cmd/ctrl/shift-click still opens the image itself
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        // land on the picture clicked without sliding past the others
        dialog.classList.add("instant");
        show(i);
        dialog.showModal();
        requestAnimationFrame(() =>
          requestAnimationFrame(() => dialog.classList.remove("instant")),
        );
      });
    });

    dialog.querySelector(".prev").addEventListener("click", () => show(at - 1));
    dialog.querySelector(".next").addEventListener("click", () => show(at + 1));
    dialog.querySelector(".zoom-close").addEventListener("click", close);

    // Esc: fade out like the close button instead of vanishing
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      close();
    });

    dialog.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        show(at - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        show(at + 1);
      }
    });
  }
})();
