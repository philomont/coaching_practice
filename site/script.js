/* 2π COACHING — site script
   1. Reveal sections on scroll.
   2. Horizontal parallax: canyon scenery slides slower than the page.
   3. Testimonial carousel: virtual-strip slide (see section 4), driven
      by an animated offset with an edge-fade void.
   4. Honors prefers-reduced-motion. */

(function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── 1. reveal on scroll ─────────────────────────── */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("visible");
          revealObserver.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

  /* ── 2. horizontal parallax — depth-sorted speeds ─── */
  if (!reduced) {
    const layers = [
      { el: document.querySelector(".mountains-far"),  maxVw: 14 },
      { el: document.querySelector(".mountains-near"), maxVw: 26 },
      { el: document.querySelector(".sand"),           maxVw: 38 },
    ];

    let ticking = false;
    function update() {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const t = max > 0 ? (window.scrollY / max) * 2 - 1 : 0; // -1 → +1
      const vw = window.innerWidth;
      layers.forEach((l) => {
        if (l.el) {
          const px = -t * (l.maxVw / 100) * vw;
          l.el.style.transform = "translateX(" + px + "px)";
        }
      });
      ticking = false;
    }
    function onScroll() {
      if (!ticking) { requestAnimationFrame(update); ticking = true; }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  }

  /* ── 3. testimonial modal ────────────────────────── */
  const modal = document.getElementById("t-modal");
  if (modal) {
    const nameEl = modal.querySelector(".modal-name");
    const bodyEl = modal.querySelector(".modal-body");
    const closeBtn = modal.querySelector(".modal-close");
    const scroller = modal.querySelector(".modal-scroll");
    const rail = modal.querySelector(".scroll-rail");
    const thumb = modal.querySelector(".scroll-thumb");
    let lastFocus = null;

    function updateBar() {
      if (!modal.classList.contains("open")) return;
      const { scrollTop, scrollHeight, clientHeight } = scroller;
      const track = rail.clientHeight;
      const thumbH = Math.max(40, Math.round((clientHeight / scrollHeight) * track));
      const maxScroll = Math.max(1, scrollHeight - clientHeight);
      const top = Math.round((scrollTop / maxScroll) * (track - thumbH));
      const show = scrollHeight > clientHeight + 4;
      rail.style.display = show ? "block" : "none";
      thumb.style.height = thumbH + "px";
      thumb.style.top = top + "px";
    }

    function open(fig) {
      const tpl = fig.querySelector("template.t-full");
      const name = fig.querySelector(".story-more")?.dataset.name
        || (fig.querySelector("figcaption")?.textContent || "").replace(/^[—\\s]+/, "");
      nameEl.textContent = name.trim();
      bodyEl.innerHTML = tpl ? tpl.innerHTML : "";
      lastFocus = document.activeElement;
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      scroller.scrollTop = 0;                 /* always open at the top */
      requestAnimationFrame(updateBar);
      closeBtn.focus();
    }

    function close() {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
      if (lastFocus) lastFocus.focus();
    }

    document.querySelectorAll(".story").forEach((fig) => {
      if (!fig.querySelector(".story-more")) return;
      fig.addEventListener("click", () => open(fig));
      fig.style.cursor = "pointer";
    });

    /* custom rail: drag the thumb; wheel/touch still work natively */
    let dragging = false, dragStartY = 0, dragStartTop = 0;
    thumb.addEventListener("pointerdown", (e) => {
      dragging = true;
      dragStartY = e.clientY;
      dragStartTop = parseFloat(thumb.style.top) || 0;
      thumb.classList.add("is-dragging");
      thumb.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    thumb.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const track = rail.clientHeight - thumb.clientHeight;
      const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      const top = Math.min(track, Math.max(0, dragStartTop + e.clientY - dragStartY));
      thumb.style.top = top + "px";
      scroller.scrollTop = (top / (track || 1)) * maxScroll;
    });
    const stopDrag = () => { dragging = false; thumb.classList.remove("is-dragging"); };
    thumb.addEventListener("pointerup", stopDrag);
    thumb.addEventListener("pointercancel", stopDrag);

    /* wheel/touch/kbd scrolling moves the thumb too */
    scroller.addEventListener("scroll", updateBar, { passive: true });
    window.addEventListener("resize", updateBar);

    closeBtn.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close(); /* backdrop click */
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("open")) close();
    });
  }

  /* ── 3.5 hero word cycler: team / yourself / your community ──
     The animated part starts right of the "r" in "your": the cycled word
     begins with a non-breaking space so "your" + "self" renders as
     "yourself". The period animates with the word: it fades out, then
     reappears tucked against the new word's right edge. */
  const cycleWord = document.getElementById("cycleWord");
  const cyclePeriod = document.getElementById("cyclePeriod");
  if (cycleWord && cyclePeriod && !reduced) {
    /* each entry: the space-separated suffix that follows "your" */
    const words = ["\u00a0team", "\u00a0self", "\u00a0community"];
    let wi = 0;
    setInterval(() => {
      cycleWord.classList.add("is-fading");
      cyclePeriod.classList.add("is-fading");
      setTimeout(() => {
        wi = (wi + 1) % words.length;
        cycleWord.textContent = words[wi];
        cycleWord.classList.remove("is-fading");
        cyclePeriod.classList.remove("is-fading");
      }, 400);
    }, 2600);
  }

  /* ── 4. testimonial carousel — continuous loop ──
     Cards sit in a fixed circular order. A single continuous offset
     slides the whole ring; each card's x = (slot - offset) * step, and
     slots are wrapped into the range [offset-1, offset+N+1) after every
     slide. The ring is infinite in feel: slot+1 is ALWAYS the next card
     in the loop, so cards enter from the right and exit left (or the
     mirror) forever, without end, without reordering. */
  const storiesTrack = document.getElementById("storiesTrack");
  if (storiesTrack) {
    const cards = Array.from(storiesTrack.children);
    const N = cards.length;

    /* shuffle the loop order once per page load */
    const order = cards.slice();
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    /* slot[k] = virtual index of the k-th card in loop order */
    const slot = new Map();           /* card -> slot, always in [offset-1, offset+N+1) */
    order.forEach((c, k) => slot.set(c, k));

    let offset = 0;                   /* continuous, card units */
    let slotW = 0, stepPx = 0, padX = 0;
    let vis = 3;
    let measuredAtWidth = 0;
    let animating = false;

    function visibleCount() {
      let v = 3;
      if (window.matchMedia("(max-width: 960px)").matches) v = 2;
      if (window.matchMedia("(max-width: 640px)").matches) v = 1;
      return Math.min(v, N);
    }

    function layout() {
      const w = storiesTrack.clientWidth;
      if (w === measuredAtWidth && slotW) { apply(); return; }
      measuredAtWidth = w;
      vis = visibleCount();
      padX = parseFloat(getComputedStyle(document.documentElement).fontSize) * 2;
      slotW = (w - 2 * padX - (vis - 1) * padX) / vis;
      stepPx = slotW + padX;
      cards.forEach(c => { c.style.width = slotW + "px"; c.style.height = "auto"; });
      let max = 0;
      cards.forEach(c => { max = Math.max(max, c.offsetHeight); });
      cards.forEach(c => { c.style.height = max + "px"; });
      const cs = getComputedStyle(storiesTrack);
      storiesTrack.style.height =
        (max + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)) + "px";
      apply();
    }

    /* wrap each card's slot into [offset-1, offset+N+1): every card
       owns a unique integer there; the wrap lands fully off-screen */
    function normalize() {
      order.forEach(c => {
        let p = slot.get(c);
        p = p - Math.floor((p - (offset - 1)) / N) * N;
        slot.set(c, p);
      });
    }

    function apply() {
      order.forEach(c => {
        const x = padX + (slot.get(c) - offset) * stepPx;
        c.style.transform = "translateX(" + x + "px)";
      });
    }

    function shift(dir) {
      if (animating || N <= vis) return;
      animating = true;
      storiesTrack.classList.add("is-animating");
      const from = offset, to = offset + dir;

      const done = () => {
        offset = to;
        normalize();
        apply();
        storiesTrack.classList.remove("is-animating");
        animating = false;
      };

      if (reduced) { done(); return; }

      const dur = 450, t0 = performance.now();
      const ease = t => 1 - Math.pow(1 - t, 3);
      (function frame(now) {
        const t = Math.min(1, (now - t0) / dur);
        offset = from + (to - from) * ease(t);
        apply();
        if (t < 1) requestAnimationFrame(frame);
        else done();
      })(t0);
    }

    storiesTrack.parentElement.querySelector(".t-prev")
      ?.addEventListener("click", () => shift(-1));
    storiesTrack.parentElement.querySelector(".t-next")
      ?.addEventListener("click", () => shift(1));
    window.matchMedia("(max-width: 960px)").addEventListener?.("change", () => { layout(); });
    window.matchMedia("(max-width: 640px)").addEventListener?.("change", () => { layout(); });
    window.addEventListener("resize", () => {
      if (storiesTrack.clientWidth !== measuredAtWidth) layout();
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => layout());
    }

    layout();
  }
})();
