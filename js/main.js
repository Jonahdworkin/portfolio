/* ==========================================================================
   Jonah Dworkin — Portfolio
   ========================================================================== */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const root = document.documentElement;
  const page = document.body.dataset.page;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (min, max, v) => Math.min(max, Math.max(min, v));

  gsap.registerPlugin(ScrollTrigger);
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  /* ------------------------------------------------------------------------
     Palette — ink and paper; the accent is only what you touch
     ------------------------------------------------------------------------ */
  const THEMES = {
    gofun: { "--bg": "rgb(241, 239, 234)", "--ink": "rgb(22, 22, 20)", "--muted": "rgb(107, 105, 100)", "--line": "rgba(22, 22, 20, 0.12)", "--accent": "rgb(183, 40, 46)", "--on-accent": "rgb(241, 239, 234)" },
    sumi: { "--bg": "rgb(22, 22, 20)", "--ink": "rgb(241, 239, 234)", "--muted": "rgb(142, 140, 134)", "--line": "rgba(241, 239, 234, 0.13)", "--accent": "rgb(210, 70, 74)", "--on-accent": "rgb(22, 22, 20)" },
  };
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  };
  let currentTheme = store.get("mode") === "day" ? "gofun" : "sumi"; // night unless you chose day
  Object.entries(THEMES[currentTheme]).forEach(([k, v]) => root.style.setProperty(k, v));
  const themeMeta = $('meta[name="theme-color"]');
  themeMeta.setAttribute("content", THEMES[currentTheme]["--bg"]);
  function setTheme(name, duration = 1) {
    if (!THEMES[name] || name === currentTheme) return;
    currentTheme = name;
    gsap.to(root, { ...THEMES[name], duration: reduced ? 0 : duration, ease: "power2.out", overwrite: true });
    themeMeta.setAttribute("content", THEMES[name]["--bg"]);
  }

  // on the home page the font lists arrive after the page does. Resolves once the browser knows a list's fonts by name
  const listed = (which) => new Promise((r) => {
    const l = $(`link[data-fonts="${which}"]`); let tries = 0;
    if (!l) return r();
    const known = () => ((l.sheet && l.media === "all" && [...document.fonts].some((f) => which === "all" ? /Plex/.test(f.family) : f.weight === "800")) || tries++ > 40 ? r() : setTimeout(known, 25));
    if (l.media === "all") return known();
    l.addEventListener("load", known); l.addEventListener("error", r);
  });
  const fontsReady = Promise.race([
    listed("all").then(() => Promise.all([
      document.fonts.load('400 1em "Instrument Serif"'),
      document.fonts.load('400 1em "IBM Plex Mono"'),
      document.fonts.load('500 1em "Zen Kaku Gothic New"', "・ー二ニ三キヰ音花桜ヽ｜"),
    ])).catch(() => {}),
    new Promise((r) => setTimeout(r, 2000)),
  ]);

  /* ------------------------------------------------------------------------
     Glyphs — the character ramp shared by the wave and the image decoder.
     Light to dense: ・ ー 二 ニ 三 キ ヰ 音
     ------------------------------------------------------------------------ */
  const RAMP = ["・", "ー", "二", "ニ", "三", "キ", "ヰ", "音"];
  const glyphCache = new Map();
  function glyphs(size, color, chars = RAMP) {
    const key = size + "|" + color + "|" + chars.join("");
    if (glyphCache.has(key)) return glyphCache.get(key);
    const set = chars.map((ch) => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d");
      g.fillStyle = color;
      g.font = `500 ${Math.round(size * 0.8)}px "Zen Kaku Gothic New", "Hiragino Sans", "Yu Gothic", sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(ch, size / 2, size / 2 + size * 0.04);
      return c;
    });
    glyphCache.set(key, set);
    return set;
  }
  fontsReady.then(() => glyphCache.clear()); // redraw once the Japanese font has arrived

  /* ------------------------------------------------------------------------
     Decoder — an image arrives as a mosaic of characters sampled from its own
     light and dark, then the characters drop away and the image resolves.
     ------------------------------------------------------------------------ */
  function makeDecoder(img) {
    let wrap = img.parentElement;
    if (!wrap.classList.contains("thumb")) {
      wrap = document.createElement("span");
      wrap.className = "decode";
      img.replaceWith(wrap);
      wrap.append(img);
    }
    const cv = document.createElement("canvas");
    cv.className = "decode__code";
    wrap.append(cv);
    const ctx = cv.getContext("2d");
    const st = { p: 0 };
    let cells = null, order = null, cols = 0, rows = 0, color = "#000", dpr = 1, cellPx = 8;

    const themeOf = () => currentTheme;
    const loaded = () => (img.complete && img.naturalWidth ? Promise.resolve() : new Promise((r) => { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); }));

    function sample() {
      const r = wrap.getBoundingClientRect();
      if (!r.width || !r.height || !img.naturalWidth) return false;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cellPx = r.width < 220 ? 7 : 9;
      cols = Math.max(4, Math.round(r.width / cellPx));
      rows = Math.max(4, Math.round(r.height / cellPx));
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      const oc = document.createElement("canvas");
      oc.width = cols; oc.height = rows;
      const o = oc.getContext("2d", { willReadFrequently: true });
      let data;
      try { o.drawImage(img, 0, 0, cols, rows); data = o.getImageData(0, 0, cols, rows).data; }
      catch { return false; } // file:// taints the canvas — fall back to a plain fade
      const theme = themeOf();
      const onDark = theme === "sumi";
      color = THEMES[theme]["--ink"];
      cells = new Float32Array(cols * rows);
      order = new Float32Array(cols * rows);
      for (let i = 0; i < cols * rows; i++) {
        const L = (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255;
        cells[i] = onDark ? L : 1 - L;
        order[i] = Math.random();
      }
      return true;
    }

    function render() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (!cells || st.p >= 1) return;
      const set = glyphs(Math.ceil(cellPx * dpr), color);
      const sx = cv.width / cols, sy = cv.height / rows;
      for (let i = 0; i < cells.length; i++) {
        if (order[i] < st.p) continue;
        const d = cells[i];
        if (d < 0.12) continue;
        let idx = Math.min(7, Math.floor(d * 8));
        if (Math.random() < 0.05) idx = (Math.random() * 8) | 0; // a little shimmer while it tunes in
        ctx.globalAlpha = 0.3 + 0.7 * d;
        ctx.drawImage(set[idx], (i % cols) * sx, ((i / cols) | 0) * sy, sx, sy);
      }
      ctx.globalAlpha = 1;
    }
    const imgAlpha = () => clamp(0, 1, (st.p - 0.3) / 0.7);

    img.style.opacity = reduced ? 1 : 0;
    return {
      reveal(delay = 0, duration = 1.2) {
        if (reduced) return;
        return loaded().then(() => {
          if (!sample()) return gsap.to(img, { opacity: 1, duration: 0.8, delay });
          cv.style.display = "";
          st.p = 0; render();
          return gsap.to(st, {
            p: 1, duration, delay, ease: "power1.inOut", overwrite: true,
            onUpdate: () => { render(); img.style.opacity = imgAlpha(); },
            onComplete: () => { img.style.opacity = 1; cv.style.display = "none"; },
          });
        });
      },
      conceal(duration = 0.55) {
        if (reduced || !sample()) return Promise.resolve();
        cv.style.display = "";
        st.p = 1;
        return gsap.to(st, {
          p: 0, duration, ease: "power2.in", overwrite: true,
          onUpdate: () => { render(); img.style.opacity = imgAlpha(); },
        });
      },
    };
  }

  /* ------------------------------------------------------------------------
     Break-apart — shared by the home wave and the project titles.
     Whatever is drawn in characters on the fixed canvas is recorded glyph by
     glyph; as you scroll, every glyph comes loose, bursts outward and flies
     into place as a row of screens — each one landing on a cell of that
     screen's own light-and-dark mosaic. Then the screens resolve underneath.
     It is tied to the scroll, so scrolling back up reassembles the source.
     env: { ctx, canvas, W(), H(), dpr(), cell(), colors(), time() }
     ------------------------------------------------------------------------ */
  function createBreakApart(env) {
    const MAXS = 14000;
    const snap = { x: new Float32Array(MAXS), y: new Float32Array(MAXS), g: new Uint8Array(MAXS), a: new Float32Array(MAXS), red: new Uint8Array(MAXS), n: 0 };
    const T = { ok: false, row: null, imgs: [], fades: [], followers: [], targets: null, parts: null, mode: "live", dirty: true, shown: -1, faded: -1 };
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

    function sampleTargets() {
      const cell = env.cell(), onDark = currentTheme === "sumi";
      const list = [];
      for (let ti = 0; ti < T.imgs.length; ti++) {
        const img = T.imgs[ti], r = img.parentElement.getBoundingClientRect();
        if (!r.width || !img.naturalWidth) return false;
        const tc = Math.max(3, Math.round(r.width / cell)), tr = Math.max(3, Math.round(r.height / cell));
        const oc = document.createElement("canvas");
        oc.width = tc; oc.height = tr;
        const o = oc.getContext("2d", { willReadFrequently: true });
        let data;
        try { o.drawImage(img, 0, 0, tc, tr); data = o.getImageData(0, 0, tc, tr).data; }
        catch { return false; } // file:// taints the canvas — keep the simple fade instead
        for (let j = 0; j < tc * tr; j++) {
          const L = (0.2126 * data[j * 4] + 0.7152 * data[j * 4 + 1] + 0.0722 * data[j * 4 + 2]) / 255;
          const d = onDark ? L : 1 - L;
          if (d < 0.14) continue;
          list.push({ t: ti, fx: ((j % tc) + 0.5) / tc, fy: (((j / tc) | 0) + 0.5) / tr, g: Math.min(7, Math.floor(d * 8)), a: 0.3 + 0.7 * d });
        }
      }
      T.targets = list.sort((a, b) => a.t - b.t || a.fx - b.fx);
      T.dirty = false;
      return true;
    }

    function buildParticles() {
      const W = env.W(), H = env.H(), cell = env.cell(), n = T.targets.length;
      if (!snap.n) { // nothing drawn yet: leave from a quiet line across the middle
        for (let i = 0; i < 400; i++) { snap.x[i] = (i / 400) * W; snap.y[i] = H / 2 - cell / 2; snap.g[i] = 1; snap.a[i] = 0.35; snap.red[i] = 0; }
        snap.n = 400;
      }
      const sn = snap.n;
      const order = Array.from({ length: sn }, (_, i) => i).sort((a, b) => snap.x[a] - snap.x[b]);
      const used = new Uint8Array(sn), P = [];
      const make = (si, tj) => {
        const dx = snap.x[si] - W / 2, dy = snap.y[si] - H / 2, len = Math.hypot(dx, dy) || 1;
        const ang = Math.random() * Math.PI * 2, mag = 70 + Math.random() * 260;
        return {
          sx: snap.x[si], sy: snap.y[si], sg: snap.g[si], sa: snap.a[si], sr: snap.red[si], tj,
          delay: Math.random() * 0.16 + (snap.x[si] / W) * 0.08,
          bx: (dx / len) * mag * 0.6 + Math.cos(ang) * mag * 0.7,
          by: (dy / len) * mag * 0.6 + Math.sin(ang) * mag * 0.7 - 40,
          rot: (Math.random() - 0.5) * 3,
          seed: (Math.random() * 8) | 0,
        };
      };
      for (let j = 0; j < n; j++) {
        const si = order[Math.min(sn - 1, Math.floor((j / n) * sn))];
        used[si] = 1;
        P.push(make(si, j));
      }
      for (let i = 0; i < sn; i++) if (!used[i]) P.push(make(i, -1)); // the rest drift off as dust
      T.parts = P;
    }

    function showImages(v) {
      if (v === T.shown) return;
      T.shown = v;
      T.imgs.forEach((img) => (img.style.opacity = v));
      T.followers.forEach((el) => (el.style.opacity = v)); // e.g. recordings playing over their first frames
      if (T.row) T.row.style.setProperty("--landed", v); // the landing frame (a phone's bezel) appears with its screen, not before
    }

    function drawParticles(p) {
      const { ctx, canvas } = env, { ink, accent, bg } = env.colors();
      const H = env.H(), dpr = env.dpr(), cell = env.cell();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const handoff = clamp(0, 1, (p - 0.9) / 0.1); // the screens take over from the characters
      showImages(handoff);
      if (handoff >= 1) return;
      const cs = Math.ceil(cell * dpr), half = cs / 2;
      const inkSet = glyphs(cs, ink), redSet = glyphs(cs, accent);
      const rects = T.imgs.map((img) => img.parentElement.getBoundingClientRect());
      const tick = Math.floor(env.time() * 14);
      for (const q of T.parts) {
        const k = clamp(0, 1, (p - q.delay) / 0.72);
        let x, y, a, g, rot, red = false;
        if (q.tj < 0) {
          if (k >= 0.6) continue;
          const e = k / 0.6;
          x = q.sx + q.bx * 1.8 * e;
          y = q.sy + q.by * 1.8 * e;
          a = Math.min(1, q.sa * 1.6) * (1 - e);
          g = k < 0.1 ? q.sg : (q.seed + tick) % 8;
          rot = q.rot * e;
        } else {
          const tg = T.targets[q.tj], r = rects[tg.t];
          const tx = r.left + tg.fx * r.width - cell / 2, ty = r.top + tg.fy * r.height - cell / 2;
          const e = ease(k), b = Math.sin(Math.PI * Math.min(1, k * 1.1));
          x = q.sx + (tx - q.sx) * e + q.bx * b;
          y = q.sy + (ty - q.sy) * e + q.by * b;
          a = Math.min(1, (q.sa + (tg.a - q.sa) * e) * (1 + 0.9 * b)) * (1 - handoff); // brighter mid-flight
          g = k < 0.1 ? q.sg : k > 0.84 ? tg.g : (q.seed + tick) % 8; // scrambles in flight, settles on landing
          rot = q.rot * b;
          red = q.sr && k < 0.3;
        }
        if (a < 0.02 || y < -2 * cell || y > H + cell) continue;
        ctx.globalAlpha = a;
        const c = Math.cos(rot), s = Math.sin(rot);
        ctx.setTransform(c, s, -s, c, x * dpr + half, y * dpr + half);
        ctx.drawImage((red ? redSet : inkSet)[g], -half, -half);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
    }

    return {
      get ok() { return T.ok; },
      reset() { snap.n = 0; },
      record(x, y, g, a, red) {
        if (snap.n >= MAXS) return;
        const k = snap.n++;
        snap.x[k] = x; snap.y[k] = y; snap.g[k] = g; snap.a[k] = a; snap.red[k] = red ? 1 : 0;
      },
      invalidate() { T.dirty = true; },
      // take over a row of screens; resolves false if it can't run (reduced motion, file://)
      adopt(row, imgs, fades = [], followers = [], endAt = null) {
        if (reduced) return Promise.resolve(false);
        T.row = row; T.imgs = imgs; T.fades = fades; T.followers = followers; T.endAt = endAt;
        const loaded = imgs.map((img) => (img.complete && img.naturalWidth ? 0 : new Promise((r) => {
          img.addEventListener("load", r, { once: true });
          img.addEventListener("error", r, { once: true });
        })));
        return Promise.all(loaded).then(() => fontsReady).then(() => (T.ok = sampleTargets()));
      },
      // 0 at the top → 1 once the row has settled 20% down the viewport (or at a given scroll position)
      progress() {
        const top = T.endAt ? T.endAt() : T.row.getBoundingClientRect().top + window.scrollY - env.H() * 0.2;
        return clamp(0, 1, window.scrollY / Math.max(1, top));
      },
      // draws the flight and returns true while it is under way; false means "draw your source"
      frame(p) {
        let drew = false;
        if (T.ok && p > 0.012) {
          if (T.mode === "live") { buildParticles(); T.mode = "parts"; }
          drawParticles(p);
          drew = true;
        } else {
          T.mode = "live";
          if (T.ok) { if (T.dirty) sampleTargets(); showImages(0); }
        }
        if (T.ok) {
          const f = clamp(0, 1, (p - 0.55) / 0.35);
          if (f !== T.faded) { T.faded = f; T.fades.forEach((el) => el && (el.style.opacity = f)); }
        }
        return drew;
      },
    };
  }

  /* ------------------------------------------------------------------------
     Navigation — hover scramble, page transitions
     ------------------------------------------------------------------------ */
  const KANA = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ";
  $$("[data-scramble]").forEach((el) => {
    const final = el.textContent;
    let raf = 0;
    el.addEventListener("mouseenter", () => {
      if (reduced) return;
      cancelAnimationFrame(raf);
      el.style.width = el.getBoundingClientRect().width + "px";
      let f = 0;
      const tick = () => {
        const k = (f++ / 1.6) | 0;
        el.textContent = [...final].map((ch, i) => (i < k || ch === " " ? ch : KANA[(Math.random() * KANA.length) | 0])).join("");
        if (k < final.length) raf = requestAnimationFrame(tick);
        else { el.textContent = final; el.style.width = ""; }
      };
      tick();
    });
  });

  const curtain = $(".curtain");
  let lenis = null;
  let leaving = false;
  let surfaceTo = null; // on pages that stand in the stream: how much of the water the page's colour covers
  function scrollToTarget(target, immediate = false) {
    if (target && target.id === "work" && root.classList.contains("has-stream")) { // stop where the first pool is whole, in the middle of the window
      const r = $(".reel__strip", target).getBoundingClientRect();
      target = Math.max(1, Math.round(r.top + window.scrollY + r.height / 2 - window.innerHeight * 0.55));
    }
    if (lenis) lenis.scrollTo(target, immediate ? { immediate: true } : { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else if (target === 0) window.scrollTo({ top: 0 });
    else if (typeof target === "number") window.scrollTo({ top: target });
    else target.scrollIntoView();
  }
  function leave(href) {
    if (leaving) return;
    leaving = true; window.dispatchEvent(new Event("leaving")); // the record fades (see player.js)
    if (reduced) return (location.href = href);
    if (surfaceTo) { // the water closes over the page
      gsap.to(".bar, main, .controls", { opacity: 0, duration: 0.4, ease: "power1.in" });
      return surfaceTo(1, 0.55, () => (location.href = href));
    }
    curtain.style.animation = "none";
    gsap.fromTo(curtain, { opacity: 0, visibility: "visible" }, {
      opacity: 1, duration: 0.4, ease: "power2.in",
      onComplete: () => (location.href = href),
    });
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return; // mailto:, other sites, file://
    const samePage = url.pathname.replace(/index\.html$/, "") === location.pathname.replace(/index\.html$/, "");
    e.preventDefault();
    if (samePage) {
      const target = url.hash && url.hash !== "#top" ? $(url.hash) : 0;
      if (target !== null) scrollToTarget(target);
      return;
    }
    leave(url.href);
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) { leaving = false; if (surfaceTo) { gsap.set(".bar, main, .controls", { opacity: 1 }); surfaceTo(0, 0.8); } gsap.set(curtain, { opacity: 0, visibility: "hidden" }); }
  });

  function startLenis() {
    if (reduced) return;
    lenis = new Lenis({ lerp: 0.09 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }


  /* ========================================================================
     HOME
     ======================================================================== */
  function initHome() {
    startLenis();
    window.scrollTo(0, 0);
    const sound = createSound();
    openHome(sound).then((ok) => { if (!ok) { openHelix(); loaded(); } });
  }
  // no WebGL2: the hero is the helix, written in characters
  function openHelix() {
    const wave = createWave($(".wave"));

    /* ---- the work: rows decode in as they arrive ---- */
    const rows = $$(".reel__row").map((row) => ({ row, decoders: $$(".thumb img", row).map(makeDecoder), shown: false, managed: false }));
    // the first row is built by the wave breaking apart (see createWave); the rest decode as they arrive
    rows[0].managed = true;
    wave.adopt(rows[0].row, $$(".thumb img", rows[0].row)).then((ok) => {
      if (ok) return;
      rows[0].managed = false;
      const r = rows[0].row.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0 && !rows[0].shown) { rows[0].shown = true; rows[0].decoders.forEach((d, i) => d.reveal(i * 0.07)); }
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const r = rows.find((x) => x.row === en.target);
        if (!en.isIntersecting || r.shown || r.managed) return;
        r.shown = true;
        r.decoders.forEach((d, i) => d.reveal(i * 0.07));
      });
    }, { threshold: 0.2 });
    rows.forEach((r) => io.observe(r.row));

    // leaving through a project: its screens fold back into characters first
    rows.forEach((r) => r.row.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      const href = r.row.href;
      Promise.all(r.decoders.map((d) => d.conceal())).then(() => leave(href));
    }, true));

    // Apple Music recordings play while you hover them
    $$(".thumb").forEach((t) => {
      const v = $("video", t);
      if (!v || !finePointer) return;
      t.addEventListener("mouseenter", () => {
        if (!v.src) v.src = v.dataset.src;
        v.play().then(() => t.classList.add("is-playing")).catch(() => {});
      });
      t.addEventListener("mouseleave", () => { v.pause(); t.classList.remove("is-playing"); });
    });

    setupModes(() => wave.recolor());
    if (location.hash === "#work") fontsReady.then(() => scrollToTarget($("#work"), true));

    /* ---- opening ---- */
    const chrome = [".bar"];
    if (reduced) { wave.amp(1, 0); return; }
    gsap.set(chrome, { opacity: 0 });
    fontsReady.then(() => {
      wave.amp(1, 2.8, 0.7);
      gsap.to(chrome, { opacity: 1, duration: 1.2, ease: "power2.out", stagger: 0.1, delay: 1.5 });
      wave.showControls(1.8);
    });
  }

  /* ---- the loading screen: it fills as the water is made ready, then clears ---- */
  const loader = $(".loader"), loaderWater = $(".loader__water");
  const hold = (e) => e.preventDefault(); // the page stays put until it can be seen
  if (loader) loader.addEventListener("wheel", hold, { passive: false });
  const loading = (p) => { if (loaderWater) loaderWater.style.transform = `translateY(${(100 - p * 86).toFixed(1)}%)`; };
  const loaded = () => { if (loader) { loader.classList.add("is-done"); loader.removeEventListener("wheel", hold); } };

  /* ---- the stream: a block of water on the bare page, and what it spills (see water.js) ---- */
  function loadStream(options) { // resolves to null wherever it can't run, and the page falls back to its characters
    const canvas = $(".stream");
    let ok = false;
    try { ok = !!canvas && !!document.createElement("canvas").getContext("webgl2"); } catch {}
    if (!ok) return Promise.resolve(null);
    return import("./water.js?v=74").then(async ({ createStream }) => {
      loading(0.12);
      const stream = createStream({
        canvas, reduced, fonts: listed("carved"), ticker: gsap.ticker,
        small: !finePointer || Math.min(window.innerWidth, window.innerHeight) < 700,
        night: () => currentTheme === "sumi",
        bg: () => THEMES[currentTheme]["--bg"].match(/\d+/g).slice(0, 3).map(Number),
        ...options,
      });
      if (stream) await stream.prepare((p) => loading(0.2 + p * 0.8)); // nothing is shown until all of it is ready
      return stream;
    }).catch((err) => { console.warn("stream: falling back —", err); return null; });
  }
  const onPage = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + window.scrollY, w: r.width, h: r.height }; };
  function wadeIn(stream) { // the first sight of the water, and everything that dims or parts it afterwards
    root.classList.add("has-stream");
    surfaceTo = (veil, duration, done) => gsap.to(stream.S, { veil, duration: reduced ? 0 : duration, ease: "power2.inOut", overwrite: true, onComplete: done });
    surfaceTo(0, 2.2);
    setupModes(() => stream.recolor());
  }

  function openHome(sound) {
    const stones = $$(".stone"), rows = $$(".reel__row"), thumbs = $$(".reel .thumb");
    root.classList.add("has-stream"); // the pools need their room before the water is measured
    rows.forEach((r) => { const n = $$(".thumb", r).length; r.style.setProperty("--n", n); r.style.setProperty("--n-narrow", n / 2); });
    return loadStream({
      screens: thumbs.map((t) => ({ pool: rows.indexOf(t.closest(".reel__row")) + 1, src: $("img", t).getAttribute("src"), rect: () => onPage(t) })),
      // each pool is as big as its row of screens, and a little water all round
      pools: () => rows.map((r) => { const b = onPage($(".reel__strip", r)), px = Math.min(b.x * 0.72, 44), py = window.innerHeight * 0.055; return { x: b.x - px, y: b.y - py, w: b.w + px * 2, h: b.h + py * 2 }; }),
      names: stones.map((a) => a.textContent.trim()), // cut into the stones
      deck: $(".deck"), sound, // the record player (see player.js)
      onTurn: () => root.classList.add("has-turned"),
      onSpill: (on) => root.classList.toggle("has-spilled", on),
      onTilt: (t) => root.classList.toggle("is-under", t > 0.45),
      onPlace: (at) => at.forEach((p, i) => {
        stones[i].style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y + window.scrollY).toFixed(1)}px)`;
        stones[i].style.setProperty("--r", p.r.toFixed(1) + "px");
      }),
    }).then((stream) => {
      if (!stream) { root.classList.remove("has-stream"); return false; }
      $(".wave").remove();
      wadeIn(stream);
      loaded();

      stones.forEach((a, i) => {
        const on = () => { if (root.classList.contains("is-turning")) return; stream.hot(i, true); stream.ring(i); }, off = () => stream.hot(i, false);
        a.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && on());
        a.addEventListener("pointerleave", off);
        a.addEventListener("focus", () => a.matches(":focus-visible") && on());
        a.addEventListener("blur", off);
      });
      // touch a screen and it rises out of the water; an Apple Music one starts to play
      thumbs.forEach((t, i) => {
        const v = $("video", t);
        t.addEventListener("pointerenter", (e) => {
          if (e.pointerType === "touch") return;
          stream.lift(i, true);
          if (!v) return;
          if (!v.src) v.src = v.dataset.src;
          v.play().then(() => t.matches(":hover") && stream.video(i, v)).catch(() => {});
        });
        t.addEventListener("pointerleave", () => { if (!up[rows.indexOf(t.closest(".reel__row"))]) stream.lift(i, false); if (v) { v.pause(); stream.video(i, null); } });
      });
      const up = rows.map(() => false), rise = () => { // each row's screens come up clear of the water as you reach them, and sink back as you go
        const H = window.innerHeight;
        rows.forEach((r, k) => {
          const b = r.getBoundingClientRect(), on = Math.abs(b.top + b.height / 2 - H / 2) < Math.max(H * 0.34, b.height / 2 - H * 0.15); if (on === up[k]) return; up[k] = on;
          thumbs.filter((t) => r.contains(t)).forEach((t, i) => setTimeout(() => up[k] === on && stream.lift(thumbs.indexOf(t), on), reduced ? 0 : 60 + i * 55));
        });
      };
      window.addEventListener("scroll", rise, { passive: true }); window.addEventListener("resize", rise); rise();
      rows.forEach((r) => {
        const all = (on) => thumbs.forEach((t, i) => r.contains(t) && stream.lift(i, on));
        r.addEventListener("focus", () => r.matches(":focus-visible") && all(true));
        r.addEventListener("blur", () => up[rows.indexOf(r)] || all(false));
        r.addEventListener("click", (e) => { // leaving through a project: all of its screens come up first
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault(); e.stopPropagation();
          all(true);
          setTimeout(() => leave(r.href), reduced ? 0 : 420);
        }, true);
      });

      const wake = () => sound.start();
      window.addEventListener("pointerdown", wake, true);
      window.addEventListener("keydown", wake, true);
      const controls = $(".controls");
      const fade = () => { const f = clamp(0, 1, 1 - window.scrollY / (window.innerHeight * 0.5)); controls.style.opacity = f; controls.style.pointerEvents = f < 0.2 ? "none" : ""; };
      window.addEventListener("scroll", fade, { passive: true });
      if (location.hash === "#work") fontsReady.then(() => scrollToTarget($("#work"), true));
      if (location.hostname === "localhost") window.__stream = stream; // for tuning
      if (reduced) return true;
      gsap.fromTo([".bar", ".controls"], { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "power2.out", delay: 0.8, onComplete: fade });
      gsap.fromTo(".turn", { opacity: 0 }, { opacity: 1, duration: 1.4, ease: "power2.out", delay: 2.2, clearProps: "opacity" });
      return true;
    });
  }

  /* ---- the same water on every page. A tank to itself, one stone in it, and pools for whatever the page has to show ---- */
  const poolRound = (els) => { // as big as what lies in it, and a little water all round
    const b = els.map(onPage), x = Math.min(...b.map((r) => r.x)), y = Math.min(...b.map((r) => r.y)), px = Math.min(parseFloat(getComputedStyle(root).getPropertyValue("--pool-x")) || 40, x * 0.72), py = window.innerHeight * 0.055;
    return { x: x - px, y: y - py, w: Math.max(...b.map((r) => r.x + r.w)) - x + px * 2, h: Math.max(...b.map((r) => r.y + r.h)) - y + py * 2 };
  };
  const water = { onSpill: (on) => root.classList.toggle("has-spilled", on), onTilt: (t) => root.classList.toggle("is-under", t > 0.45) };
  const shadeBar = () => { const f = () => root.classList.toggle("is-under", window.scrollY > window.innerHeight * 0.3); window.addEventListener("scroll", f, { passive: true }); f(); }; // on a phone the page fades out under the menu (css)
  function arrive(stream) { // the page comes up out of the loading screen
    wadeIn(stream);
    loaded();
    const controls = $(".controls"), gloss = $(".gloss");
    const fade = () => { const f = clamp(0, 1, 1 - window.scrollY / (window.innerHeight * 0.5)); for (const el of [controls, gloss]) if (el) { el.style.opacity = f; el.style.pointerEvents = f < 0.2 ? "none" : ""; } };
    window.addEventListener("scroll", fade, { passive: true }); shadeBar();
    if (location.hostname === "localhost") window.__stream = stream; // for tuning
    if (!reduced) gsap.fromTo([".bar", ".controls", ".gloss"].filter((x) => $(x)), { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "power2.out", delay: 0.8, onComplete: fade });
  }

  /* ---- a project: its own stone, then its screens, rising clear of the water as you reach them,
     and where the water ends, the stone of the next project ---- */
  const STONES = ["New Deal", "Cue", "Apple Music"];
  function openProject() {
    const main = $(".proj"), hero = $(".proj-hero"), next = $(".proj-next"), nextName = $("[data-scramble]", next).textContent.trim();
    const el = (tag, cls, attrs = {}) => { const e = document.createElement(tag); e.className = cls; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const reel = el("section", "reel reel--own", { "aria-label": $(".ring").getAttribute("aria-label") });
    const row = (things, cls) => { const r = el("div", "reel__row " + cls, { "data-pool": "" }), strip = el("div", "reel__strip"); r.style.setProperty("--n", things.length); strip.append(...things); r.append(strip); reel.append(r); return r; };
    const screens = $$(".ring__item:not([aria-hidden]) .thumb").map((t) => { const c = t.cloneNode(true); c.classList.remove("ring__screen"); return c; }), per = +main.dataset.perPool || 4;
    for (let i = 0; i < screens.length; i += per) row(screens.slice(i, i + per), "reel__row--" + per);
    const films = $$(".films__item").map((f) => f.cloneNode(true)); if (films.length) row(films, "reel__row--films");
    const onward = el("a", "reel__row reel__row--next", { href: next.getAttribute("href"), "data-pool": "", "aria-label": `Next project: ${nextName}` });
    onward.innerHTML = '<span class="reel__meta mono"><span class="reel__name">Next</span><span class="reel__go">View →</span></span><span class="reel__strip"></span>';
    reel.append(onward);
    hero.after(reel);
    hero.classList.add("hero");
    root.classList.add("has-stream");
    const rows = $$(".reel__row", reel), thumbs = $$(".thumb", reel);
    return loadStream({
      ...water,
      scene: {
        name: hero.dataset.title, cast: [{ stone: STONES.indexOf(hero.dataset.title), fine: true }, { stone: STONES.indexOf(nextName), pool: rows.length }],
        wide: { pool: [0, -0.2, 4.7, 3.0], gap: [1.9, 2.2], stones: [[-0.85, -0.45, 1.62], [0, 0.1, 1.15]], koi: [[2.9, 1.3, 2.5], [2.5, -1.4, 0.4]] },
        tall: { pool: [0, -0.4, 1.98, 3.5], gap: [0.8, 0.95], stones: [[-0.25, -0.95, 1.12], [0, 0.1, 0.86]], koi: [[0.9, 1.6, 2.6], [-0.8, 2.2, 0.2]] },
      },
      names: [hero.dataset.title, nextName],
      screens: thumbs.map((t) => ({ pool: rows.indexOf(t.closest(".reel__row")) + 1, kind: t.closest(".films__item") ? "film" : "phone", src: $("img", t).getAttribute("src"), rect: () => onPage(t) })),
      pools: () => rows.map((r) => poolRound(r === onward ? [$(".reel__strip", r)] : $$(".thumb", r))),
    }).then((stream) => {
      if (!stream) { reel.remove(); hero.classList.remove("hero"); root.classList.remove("has-stream"); return false; }
      $(".wave").remove();
      arrive(stream);
      const at = (t) => thumbs.indexOf(t);
      const play = (t, asked) => { const v = $("video", t); if (!v || (reduced && asked !== true)) return; if (!v.src) v.src = v.dataset.src; v.play().then(() => stream.video(at(t), v)).catch(() => {}); };

      // recordings take turns, left to right; point at one and it goes next. Films play side by side
      const pools = rows.filter((r) => r !== onward).map((r) => {
        const mine = $$(".thumb", r), p = { r, mine, on: false, now: null }, turns = $(".films__item", r) ? [] : mine.filter((t) => $("video", t));
        p.start = () => { if (!turns.length) return mine.forEach(play); play((p.now = p.now || turns[0])); };
        p.stop = () => mine.forEach((t) => { const v = $("video", t); if (v) v.pause(); });
        turns.forEach((t, i) => {
          const v = $("video", t); v.loop = false; v.removeAttribute("loop");
          const go = (to) => { if (p.now !== to) { if (p.now) $("video", p.now).pause(); p.now = to; } if (p.on) play(to); };
          v.addEventListener("ended", () => { if (p.on && p.now === t) go(turns[(i + 1) % turns.length]); });
          t.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && go(t));
          t.addEventListener("click", () => go(t));
        });
        return p;
      });
      // the screens rise as their pool reaches the middle of the window, one after another, and sink back as it goes
      const tide = () => {
        const H = window.innerHeight;
        for (const p of pools) {
          const b = p.r.getBoundingClientRect(), off = Math.abs(b.top + b.height / 2 - H / 2), on = off < Math.max(H * 0.30, b.height / 2 - H * 0.2);
          if (on === p.on) continue;
          p.on = on; on ? p.start() : p.stop();
          p.mine.forEach((t, i) => setTimeout(() => stream.lift(at(t), p.on), reduced ? 0 : 60 + i * 80));
        }
      };
      window.addEventListener("scroll", tide, { passive: true }); window.addEventListener("resize", tide); tide();

      const items = films.map((f) => ({ f, v: $("video", f), b: $(".films__sound", f) })); // click a film to hear it; one at a time
      const hear = (o, on) => { o.v.muted = !on; o.b.setAttribute("aria-pressed", String(on)); };
      items.forEach((o) => o.f.addEventListener("click", () => { const on = o.v.muted; items.forEach((x) => hear(x, x === o && on)); play($(".thumb", o.f), true); }));

      const warm = (on) => () => { stream.hot(1, on); if (on) stream.ring(1); };
      onward.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && warm(true)()); onward.addEventListener("pointerleave", warm(false));
      onward.addEventListener("focus", () => onward.matches(":focus-visible") && warm(true)()); onward.addEventListener("blur", warm(false));
      return true;
    });
  }

  /* ---- New Deal: a purple pebble and a blue one, the artist and the label (js/pebbles.js) ---- */
  async function openPebbles() {
    const thumbs = $$(".deal .thumb"), sides = $$(".deal__side"), name = $(".deal__name"), pair = $(".loader__pair");
    root.classList.add("has-stream");
    const [{ createPebbles }] = await Promise.all([import("./pebbles.js?v=1"), Promise.race([document.fonts.ready.then(() => document.fonts.load('600 100px "Archivo"', "New Deal")), new Promise((r) => setTimeout(r, 2500))])]);
    await document.fonts.load('600 100px "Archivo"', "New Deal").catch(() => {});
    const rgb = (k) => THEMES[currentTheme][k].match(/\d+/g).slice(0, 3).map(Number);
    const stream = await createPebbles({
      canvas: $(".stream"), reduced, ticker: gsap.ticker, onProgress: (p) => pair && pair.style.setProperty("--load", p),
      colors: () => ({ bg: rgb("--bg"), ink: rgb("--ink"), night: currentTheme === "sumi" }),
      title: { family: '"Archivo", "Helvetica Neue", Arial, sans-serif', weight: 600, rect: () => { const r = onPage(name), size = parseFloat(getComputedStyle(name).fontSize), two = window.innerWidth <= 700; return { ...r, size, lines: two ? ["New", "Deal"] : ["New Deal"] }; } },
      phones: thumbs.map((t) => ({ src: $("img", t).getAttribute("src"), rect: () => onPage(t) })),
      // where the pebbles lie at each stop on the way down: the name, the question, the artist's side, the label's side, the deal
      stages: (W, H) => {
        const tall = W <= 700, mid = (el) => { const r = onPage(el); return { cx: r.x + r.w / 2, cy: r.y + r.h / 2, ...r }; }, stop = (el) => { const m = mid(el); return m.cy - H / 2; };
        const n = mid(name), ask = mid($(".deal__strip", sides[0])), art = mid($(".deal__strip", sides[1])), lab = mid($(".deal__strip", sides[2])), end = mid($(".deal__done"));
        const A = tall ? W * 0.27 : Math.min(W * 0.15, H * 0.255), a = tall ? W * 0.21 : Math.min(W * 0.115, H * 0.19), s = tall ? W * 0.17 : Math.min(W * 0.085, H * 0.14), e = tall ? W * 0.285 : Math.min(W * 0.185, H * 0.32);
        const last = lastView(tall), fit = Math.min(e, last.h * 0.46), P = Math.PI, egg = (x, y, a_, r) => ({ x, y, a: a_, r });
        return [
          { at: 0, eggs: tall ? [egg(W * 0.30, n.cy - n.h * 0.62, A, P + 0.35), egg(W * 0.70, n.cy + n.h * 0.60, A, 0.3)] : [egg(n.cx - W * 0.292, n.cy + H * 0.16, A, P - 0.22), egg(n.cx + W * 0.292, n.cy - H * 0.16, A, -0.2)] },
          { at: stop(sides[0]), eggs: tall ? [egg(ask.x - a * 0.28, ask.cy - ask.h * 0.06, a, P + 0.5), egg(ask.x + ask.w + a * 0.12, ask.cy + ask.h * 0.46, a, 0.5)] : [egg(ask.x - a * 1.18, ask.cy - ask.h * 0.12, a, P + 0.12), egg(ask.x + ask.w + a * 1.18, ask.cy + ask.h * 0.2, a, 0.12)] },
          { at: stop(sides[1]), eggs: [egg(art.x + (tall ? s * 0.5 : -s * 0.2), art.y - s * (tall ? 0.25 : 0.1), s, P + 0.4), egg(W + a * 1.6, art.cy + art.h * 0.2, a, 0.4)] },
          { at: stop(sides[2]), eggs: [egg(-a * 1.6, lab.cy + lab.h * 0.1, a, P - 0.3), egg(lab.x + lab.w + (tall ? -s * 0.5 : s * 0.2), lab.y + lab.h + s * (tall ? 0.2 : 0.05), s, 0.4)] },
          { at: last.at, eggs: [egg(end.cx - fit * 0.62, last.y, fit, P), egg(end.cx + fit * 0.62, last.y, fit, 0)] },
        ];
      },
    });
    if (!stream) throw new Error("no WebGL2");
    arrive(stream);
    thumbs.forEach((t, i) => { t.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && stream.lift(i, true)); t.addEventListener("pointerleave", () => stream.lift(i, false)); });
    // the window's light follows the cursor a little, and a pebble can be picked up
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      stream.look((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1); stream.drag(e.clientX, e.clientY);
      root.classList.toggle("is-over-glass", !stream.held && !e.target.closest("a, button") && stream.over(e.clientX, e.clientY) >= 0);
    });
    window.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" || e.button || e.target.closest("a, button")) return; const i = stream.over(e.clientX, e.clientY); if (i < 0) return; e.preventDefault(); stream.grab(i, e.clientX, e.clientY); root.classList.add("is-holding"); });
    for (const k of ["pointerup", "pointercancel", "blur"]) window.addEventListener(k, () => { stream.drop(); root.classList.remove("is-holding"); });
  }

  /* ---- about: a cherry tree on a rock, and six photographs in the water, like prints being washed ---- */
  // the end of a project page: the room left between the menu and the next project's name, with the page scrolled all the way down
  const lastView = () => { const H = window.innerHeight, at = Math.max(1, root.scrollHeight - H), top = 64, foot = onPage($(".deal__end")).y - at; return { at, h: foot - top, y: at + (top + foot) / 2 }; };
  /* ---- Apple Music: a slab of glass that takes the colour of the song (js/desk.js, js/slab.js) ---- */
  const size = (el) => parseFloat(getComputedStyle(el).fontSize);
  const THINGS = {
    slab: {
      file: "./slab.js?v=2", pick: "slab", face: '"Inter"', family: '"Inter", -apple-system, "Helvetica Neue", Arial, sans-serif', lines: (tall) => (tall ? ["Apple", "Music"] : ["Apple Music"]), spacing: -0.055, base: 0.79,
      stages: ({ W, H, tall, mid, stop, sides, name, done, last }) => {
        const n = mid(name), end = mid(done), a = tall ? W * 0.25 : Math.min(W * 0.135, H * 0.225);
        return [
          tall ? { at: 0, x: W * 0.62, y: n.cy + n.h * 0.10, a: W * 0.29, r: 0.22, z: 0.10 } : { at: 0, x: n.cx + W * 0.045, y: n.cy + H * 0.02, a: Math.min(W * 0.145, H * 0.25), r: 0.20, z: 0.10 },
          ...sides.map((el, i) => { const p = mid($(".thumb", el)), way = i % 2 ? -1 : 1; return { at: stop(el), x: p.cx + way * (p.w / 2 + a * (tall ? 0.22 : 0.62)), y: p.cy + p.h * (tall ? 0.36 : [0.16, -0.14, 0.18, -0.12][i]), a, r: way * [-0.16, 0.13, 0.12, -0.14][i], z: 0.12 }; }),
          { at: last.at, x: end.cx, y: last.y, a: Math.min(W * 0.32, last.h * 0.38), r: 0.12, z: 0.12 },
        ];
      },
    },
  };
  async function openDesk(kind) {
    const T = THINGS[kind], thumbs = $$(".deal .thumb"), sides = $$(".deal__side"), name = $(".deal__name"), done = $(".deal__done"), meter = $(".loader > [class]"), text = name.textContent;
    root.classList.add("has-stream");
    const wait = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 2500))]), face = () => Promise.all([document.fonts.load(`600 100px ${T.face}`, text)] ).catch(() => {});
    const [{ createDesk }, made] = await Promise.all([import("./desk.js?v=2"), import(T.file), wait(document.fonts.ready.then(face).then(face))]);
    const rgb = (k) => THEMES[currentTheme][k].match(/\d+/g).slice(0, 3).map(Number), tall = () => window.innerWidth <= 700;
    const videos = thumbs.map((t) => $("video", t));
    const stream = await createDesk({
      canvas: $(".stream"), reduced, ticker: gsap.ticker, onProgress: (p) => meter && meter.style.setProperty("--load", p), thing: made[T.pick],
      colors: () => ({ bg: rgb("--bg"), ink: rgb("--ink"), night: currentTheme === "sumi" }),
      title: { family: T.family, weight: 600, spacing: T.spacing, base: T.base, rect: () => ({ ...onPage(name), size: parseFloat(getComputedStyle(name).fontSize), lines: T.lines(tall()) }) },
      items: thumbs.map((t, i) => ({ src: $("img", t).getAttribute("src"), video: videos[i], film_: t.classList.contains("thumb--film"), rect: () => onPage(t) })),
      stages: (W, H) => { const mid = (el) => { const r = onPage(el); return { cx: r.x + r.w / 2, cy: r.y + r.h / 2, ...r }; }; return T.stages({ W, H, tall: tall(), mid, stop: (el) => mid(el).cy - H / 2, sides, strip: (el) => $(".deal__strip", el), name, done, last: lastView() }); },
    });
    if (!stream) throw new Error("no WebGL2");
    arrive(stream);
    thumbs.forEach((t, i) => { t.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && stream.lift(i, true)); t.addEventListener("pointerleave", () => stream.lift(i, false)); });

    // recordings and films play while they are near the middle of the window, and fetch themselves just before
    const start = (v) => { if (!v.src) { v.src = v.dataset.src; v.preload = "auto"; } return v.play().catch(() => {}); };
    const tide = () => {
      const H = window.innerHeight; let best = -1, near = 1e9;
      thumbs.forEach((t, i) => {
        const v = videos[i]; if (!v) return; const b = t.getBoundingClientRect(), off = Math.abs(b.top + b.height / 2 - H / 2);
        if (off < near) { near = off; best = i; }
        if (off < H * 1.6 && !v.src && !reduced) { v.src = v.dataset.src; v.preload = "auto"; }
        if (off < H * 0.72 && !reduced) { if (v.paused) start(v); } else if (!v.paused) v.pause();
      });
      if (kind === "slab" && best >= 0) stream.own.play(best);
    };
    window.addEventListener("scroll", tide, { passive: true }); window.addEventListener("resize", tide); tide();

    // the window's light follows the cursor a little; and the glass can be picked up and thrown. With a finger: sideways takes hold of it, up and down still scrolls the page
    window.addEventListener("pointermove", (e) => {
      stream.drag(e.clientX, e.clientY); if (e.pointerType === "touch") return;
      stream.look((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
      root.classList.toggle("is-over-glass", !stream.held && !e.target.closest("a, button") && stream.over(e.clientX, e.clientY));
    });
    let took = false; window.addEventListener("click", (e) => { if (took) { took = false; e.stopPropagation(); e.preventDefault(); } }, true); // a hand on the thing is not a click on what lies under it
    window.addEventListener("pointerdown", (e) => { took = false; if (!e.isPrimary || e.button || e.target.closest("a, button") || !stream.over(e.clientX, e.clientY)) return; took = true; if (e.pointerType !== "touch") e.preventDefault(); stream.grab(e.clientX, e.clientY); root.classList.add("is-holding"); });
    for (const k of ["pointerup", "pointercancel", "blur"]) window.addEventListener(k, () => { stream.drop(k === "pointerup"); root.classList.remove("is-holding"); });
  }

  /* ---- Cue: a journal, and the app's screens are its pages (js/journal.js) ---- */
  async function openJournal() {
    const name = $(".deal__name"), book = $(".journal"), foot = $(".deal__end"), meter = $(".loader > [class]"), text = name.textContent, face = '"Source Serif 4"', tall = () => window.innerWidth <= 700, rgb = (k) => THEMES[currentTheme][k].match(/\d+/g).slice(0, 3).map(Number);
    root.classList.add("has-stream");
    const fonts = () => Promise.all([500, 600].map((w) => document.fonts.load(`${w} 40px ${face}`, text + "1"))).catch(() => {});
    const [{ createJournal }] = await Promise.all([import("./journal.js?v=7"), Promise.race([document.fonts.ready.then(fonts).then(fonts), new Promise((r) => setTimeout(r, 2500))])]);
    const films = $$(".films__item", book).map((f, i) => ({ src: $("img", f).getAttribute("src"), video: $("video", f), button: $$(".films__sound", book)[i] }));
    const start = (v) => { if (!v.src) { v.src = v.dataset.src; v.preload = "auto"; } return v.play().catch(() => {}); };
    const hear = (i) => { const on = films[i].video.muted; films.forEach((f, k) => { f.video.muted = !(k === i && on); f.button.setAttribute("aria-pressed", String(k === i && on)); }); if (on) start(films[i].video); };
    const stream = await createJournal({
      canvas: $(".stream"), reduced, ticker: gsap.ticker, tall, films, onProgress: (p) => meter && meter.style.setProperty("--load", p),
      colors: () => ({ bg: rgb("--bg"), ink: rgb("--ink"), night: currentTheme === "sumi" }),
      title: { text, family: `${face}, "New York", Georgia, serif`, spacing: -0.05, base: 0.76, rect: () => ({ ...onPage(name), size: parseFloat(getComputedStyle(name).fontSize) }) },
      screens: $$(".journal__page", book).map((p) => ({ src: $("img", p).getAttribute("src") })),
      layout: ({ W, page, turns }) => { // where the book lies when the page is opened, while it is read, and once it is shut again; and how far apart its pages are
        const H = window.innerHeight, open = H * 0.9, step = H * (tall() ? 0.45 : 0.6), shut = open + turns * step + H * 0.3, end = shut + H * 0.95;
        book.style.height = Math.round(end + H - onPage(book).y - foot.offsetHeight) + "px"; const last = lastView();
        return { open, step, shut, end: last.at,
          hero: tall() ? { x: W * 0.52, y: H * 0.60, s: Math.min(H * 0.50, W * 1.05), r: 0.07, lean: 0.40, side: -0.09 } : { x: W * 0.768, y: H * 0.505, s: Math.min(H * 0.71, W * 0.47), r: 0.08, lean: 0.40, side: -0.10 },
          mid: { x: W / 2, y: H * (tall() ? 0.505 : 0.525), s: tall() ? Math.min(H * 0.80, (W - 30) / page) : Math.min(H * 0.82, (W - 90) / (page * 2)), r: 0, lean: 0.10, side: 0 },
          foot: { x: W / 2, y: last.y - last.at, s: Math.min(last.h * 0.84, W * 1.25), r: -0.06, lean: 0.36, side: 0.09 } }; },
      onTurn: ({ now, still, p, spots }) => {
        films.forEach((f, i) => { const s = spots.find((x) => x.film === i), near = Math.abs(p - s.at), v = f.video;
          if (near < 2.6 && !v.src && !reduced) { v.src = v.dataset.src; v.preload = "auto"; }
          if (near < 0.6 && !reduced) { if (v.paused) start(v); } else if (near >= 0.6) { if (!v.paused) v.pause(); if (!v.muted) { v.muted = true; f.button.setAttribute("aria-pressed", "false"); } }
          f.button.classList.toggle("is-here", s.on); if (s.on) f.button.style.transform = `translate(${Math.round(s.corner[0] + 8)}px, ${Math.round(s.corner[1] + 2)}px)`; }); },
    });
    if (!stream) throw new Error("no WebGL2");
    arrive(stream); films.forEach((f, i) => f.button.addEventListener("click", () => hear(i)));

    // to a page: the book is already there, so the window jumps and the page turns; from outside it, the window travels
    const go = (n) => { n = clamp(-1, stream.last + 1, n); const y = window.scrollY, to = stream.where(n), a = stream.where(0) - 4, b = stream.where(stream.last) + window.innerHeight * 0.25; stream.pin(n); scrollToTarget(to, y >= a && y <= b && to >= a && to <= b); };
    for (const k of ["wheel", "touchmove"]) window.addEventListener(k, () => stream.held || stream.pin(null), { passive: true });
    window.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && !e.metaKey && !e.altKey) { e.preventDefault(); go(Math.round(stream.book.p) + d); } });
    window.addEventListener("pointermove", (e) => {
      stream.drag(e.clientX, e.clientY); if (e.pointerType === "touch") return; const free = !stream.held && !e.target.closest("a, button");
      stream.look((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
      root.classList.toggle("is-over-glass", free && !!stream.over(e.clientX, e.clientY)); root.classList.toggle("is-over-film", free && stream.film(e.clientX, e.clientY) >= 0);
    });
    window.addEventListener("pointerdown", (e) => { if (!e.isPrimary || e.button || e.target.closest("a, button") || !stream.grab(e.clientX, e.clientY)) return; if (e.pointerType !== "touch") e.preventDefault(); root.classList.add("is-holding"); });
    for (const k of ["pointerup", "pointercancel", "blur"]) window.addEventListener(k, (e) => {
      const r = stream.drop(k === "pointerup"); root.classList.remove("is-holding"); if (!r || k !== "pointerup") return; if (!r.tap) return go(r.n);
      const f = stream.film(e.clientX, e.clientY); if (f >= 0) return hear(f); if (r.n < 0) return go(0); if (r.n > stream.last) return go(stream.last); go(r.n + (r.side > (tall() ? 0.12 : 0) ? 1 : -1)); });
  }

  /* ---- About: the cherry tree in its tray, against the page (js/bonsai.js) ---- */
  async function openAbout() {
    const hero = $(".about-hero"), prints = $$(".photos__print"), canvas = $(".stream"), disc = $(".loader > [class]");
    let ok = false; try { ok = !!document.createElement("canvas").getContext("webgl2"); } catch {}
    if (!ok) return false;
    root.classList.add("has-stream");
    try {
      const pictures = Promise.all(prints.map((p) => { const im = $("img", p); im.loading = "eager"; im.decoding = "sync"; return im.decode().catch(() => {}); })); // decoded behind the loading screen, not on the way down
      const { createBonsai } = await import("./bonsai.js?v=3");
      const stream = await createBonsai({
        canvas, reduced, ticker: gsap.ticker, small: !finePointer || Math.min(window.innerWidth, window.innerHeight) < 700, night: () => currentTheme === "sumi", onProgress: (p) => disc && disc.style.setProperty("--load", p),
        layout: (W, H) => { const h = onPage(hero), tall = W < 800, [a, b] = $$(".about-hero__name span").map(onPage), under = W <= H * 1.2 && !tall, unit = tall ? Math.min(W * 0.36, H * 0.215) : under ? Math.min(W * 0.30, (h.y + h.h * 0.80 - a.y - a.h) / 2.45) : Math.min(H * 0.29, W * 0.205); return { unit, x: tall ? W * 0.5 : (a.x + a.w + b.x) / 2 - unit * 0.16, base: h.y + h.h * (tall || under ? 0.80 : 0.865), petal: tall ? 1.25 : 1, edges: prints.map(onPage) }; },
      });
      await Promise.race([pictures, new Promise((r) => setTimeout(r, 2500))]);
      $(".blossom").remove();
      const veil = (to, duration, done) => gsap.to(canvas, { opacity: to, duration: reduced ? 0 : duration, ease: "power2.inOut", overwrite: true, onComplete: done });
      surfaceTo = (v, duration, done) => veil(1 - v, duration, done); // day and night: the tree goes, the page turns, the tree is back
      gsap.set(canvas, { opacity: 0 }); veil(1, 1.6); setupModes(() => stream.recolor());
      loaded();
      const controls = $(".controls"), soft = [controls, $(".gloss"), $(".about-hero__jp")], fade = () => { const f = clamp(0, 1, 1 - window.scrollY / (window.innerHeight * 0.5)); for (const el of soft) el.style.opacity = f; controls.style.pointerEvents = f < 0.2 ? "none" : ""; };
      window.addEventListener("scroll", fade, { passive: true }); shadeBar(); if (location.hostname === "localhost") window.__stream = stream; // for tuning
      if (!reduced) { gsap.fromTo(".about-hero__name", { opacity: 0 }, { opacity: 1, duration: 1.4, ease: "power2.out", delay: 0.2 }); gsap.fromTo([".bar", ...soft], { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "power2.out", delay: 0.8, onComplete: fade }); }
      window.addEventListener("load", () => stream.resize()); document.fonts.ready.then(() => stream.resize());
      // move through the branches to shake petals loose; click for a gust
      let x = 0;
      hero.addEventListener("pointermove", (e) => { const d = Math.abs(e.clientX - x); x = e.clientX; if (e.pointerType !== "touch" && d < 200 && e.clientY < window.innerHeight * 0.55 && Math.abs(e.clientX - window.innerWidth * 0.5) < window.innerHeight * 0.36) stream.shake(d * 0.0009); });
      hero.addEventListener("click", (e) => stream.blow(e.clientX < window.innerWidth / 2 ? 1 : -1));
      return true;
    } catch (err) { console.warn("bonsai: falling back —", err); root.classList.remove("has-stream"); return false; }
  }

  /* ---- the wave ----------------------------------------------------------
     Two strands of a standing wave on a character grid. The cursor bends it
     like a string and swells it with how fast you move; a click plucks it and
     sends a ripple along. Scrolling lets it fall back to
     silence and scatter. It makes no sound.
     ------------------------------------------------------------------------ */
  const STRINGS = 13; // along the helix, one rung each
  function createWave(canvas) {
    const ctx = canvas.getContext("2d");
    const S = { t: 0, amp: 0, mu: 0.5, muT: 0.5, energy: 0, energyT: 0, lastMove: 0, pull: 0, pullT: 0, pullV: 0, spin: 0, phase: 0, scroll: 0 };
    const ripples = [];
    const TURNS = 4 * Math.PI; // how far the helix winds across the screen: 2 turns
    const CYCLE = (2 * Math.PI) / TURNS; // one period of the wave, as a fraction of the screen width
    let W = 0, H = 0, dpr = 1, cell = 14, cols = 0, rows = 0, ink = "#fff", accent = "#f00", bg = "#000";

    const css = (n) => getComputedStyle(root).getPropertyValue(n).trim();
    let ba = null; // break-apart, set up below
    const recolor = () => { ink = css("--ink"); accent = css("--accent"); bg = css("--bg"); if (ba) ba.invalidate(); };
    function resize() {
      W = window.innerWidth; H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cell = W < 800 ? 11 : 14;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      cols = Math.floor(W / cell);
      rows = Math.floor(H / cell);
      if (ba) ba.invalidate();
    }
    resize(); recolor();
    window.addEventListener("resize", resize);
    ba = createBreakApart({ ctx, canvas, W: () => W, H: () => H, dpr: () => dpr, cell: () => cell, colors: () => ({ ink, accent, bg }), time: () => S.t });

    // the helix lies across a wide screen and stands up the middle of a tall one (a phone)
    const upright = () => H > W * 1.15;
    const alongN = () => (upright() ? rows : cols), acrossN = () => (upright() ? cols : rows);
    const alongOf = (e) => (upright() ? e.clientY / H : e.clientX / W); // 0…1 along the helix
    const acrossOf = (e) => ((upright() ? e.clientX - W / 2 : e.clientY - H / 2) / cell); // cells from its axis
    // its radius: the helix fills a little over half the screen's height (or most of a phone's width)
    const Arows = () => (upright() ? Math.min(cols * 0.36, rows * 0.4) : Math.min(rows * 0.37, cols * 0.4));
    const band = () => Arows() + 8;
    /* ---- the wave in 3D: a double helix ------------------------------------
       Two strands wind around the wave's axis half a turn apart, and the helix turns as the
       wave travels. Each strand is a round tube lit from the upper left — a highlight running
       along it, falling into shadow on the far side — written in the character ramp. Nearer
       parts are bigger and brighter (perspective), farther parts thinner and fogged. Every cell
       keeps only the nearest surface, and a thin gap is cut around whatever is in front, so the
       far strand clearly passes behind. Thirteen rungs, one per string, join the strands
       like a ladder; as the helix turns they lengthen, shorten and slip behind the strands.
       Pluck a string and its rung shivers red. */
    const RUNG = ["｜"], RUNG_UPRIGHT = ["ー"]; // a rung runs across the helix
    const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
    const LIGHT = unit(-0.3, -0.5, 0.81), HALF = unit(LIGHT[0], LIGHT[1], LIGHT[2] + 1); // y runs down the screen
    const plucked = new Float32Array(32).fill(-99), pluckVel = new Float32Array(32);
    let zbuf, lum, kind, redc, nearz, drawAt, sY, sZ, sR, cFade, cLit, rungShift; // grid buffers, and per-step buffers along the helix
    const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

    // the shape of the wave at one horizontal position (u = 0…1 across the screen)
    function column(u) {
      const t = S.t, quiet = 1 - S.scroll;
      const env = 0.6 + 0.4 * Math.pow(Math.sin(Math.PI * clamp(0, 1, u)), 0.8); // reaches both edges, narrowing towards them
      const touch = S.energy * Math.exp(-Math.pow((u - S.mu) / 0.12, 2));
      let rip = 0;
      for (const r of ripples) {
        const age = t - r.t0;
        const d = Math.abs(u - r.u) - age * 0.5;
        rip += r.s * Math.exp(-Math.pow(d / 0.06, 2)) * Math.exp(-age * 1.3);
      }
      const A = S.amp * quiet * Arows() * env * (0.72 + 0.12 * Math.sin(t * 0.5 + u * 4) + 0.35 * touch + 0.3 * Math.min(rip, 1.2));
      const bend = S.pull * quiet * Math.exp(-Math.pow((u - S.mu) / 0.14, 2)) * env;
      const th = u * TURNS - t * 0.75 - S.phase; // turns slowly on its own, and with your hand
      return { env, touch, rip, A, bend, th };
    }

    function draw() {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ba.reset();
      if (S.scroll >= 0.999) return;
      const cs = Math.ceil(cell * dpr);
      const UP = upright(), AN = alongN(), XN = acrossN();
      const inkSet = glyphs(cs, ink), redSet = glyphs(cs, accent);
      const inkRung = glyphs(cs, ink, UP ? RUNG_UPRIGHT : RUNG)[0], redRung = glyphs(cs, accent, UP ? RUNG_UPRIGHT : RUNG)[0];
      const ox = ((W - cols * cell) / 2) * dpr, oy = ((H - rows * cell) / 2) * dpr;
      const mid = (XN - 1) / 2;
      const scatter = S.scroll * S.scroll * 26;
      // a cell by its step along the helix (a) and its offset across it (x)
      const at = UP ? (a, x) => a * cols + x : (a, x) => x * cols + a;
      // the screen's across direction, and its along direction, as unit vectors (y runs down)
      const [axX, axY, xxX, xxY] = UP ? [0, 1, 1, 0] : [1, 0, 0, 1];

      const N = cols * rows;
      if (!zbuf || zbuf.length !== N || sY.length !== AN * 2) {
        zbuf = new Float32Array(N); lum = new Float32Array(N); kind = new Uint8Array(N); redc = new Uint8Array(N); nearz = new Float32Array(N); drawAt = new Float32Array(N);
        sY = new Float32Array(AN * 2); sZ = new Float32Array(AN * 2); sR = new Float32Array(AN * 2);
        cFade = new Float32Array(AN); cLit = new Uint8Array(AN); rungShift = new Float32Array(AN);
      }
      zbuf.fill(-1e9); nearz.fill(-1e9); kind.fill(0); redc.fill(0); rungShift.fill(0);

      const Rmax = Math.max(1, Arows());
      const F = Rmax * 4; // camera distance, in cells: nearer points up to ⅓ larger, farther ones ⅕ smaller
      const tube = Math.max(1.3, Rmax * 0.12); // strand radius, in cells
      // how far in front something must be to cut a gap around itself (more than a strand's own depth changes from cell to cell)
      const gap = tube * 1.4 + Rmax * (TURNS / AN) * 1.6 + 1.5;

      // both strands, step by step along the helix: offset across, depth, radius
      for (let a = 0; a < AN; a++) {
        const { env, touch, rip, A, bend, th } = column((a + 0.5) / AN);
        const ua = (a + 0.5) / AN, ends = UP ? clamp(0, 1, (ua - 0.06) / 0.08) * clamp(0, 1, (0.94 - ua) / 0.08) : 1; // upright, it fades out before the bar and the switch
        cFade[a] = Math.min(1, env * 2.5) * ends;
        cLit[a] = touch > 0.64 || rip > 0.12 ? 1 : 0; // red while you move through it or pluck it, not while you rest on it
        for (let j = 0; j < 2; j++) {
          const ang = th + j * Math.PI, y = A * Math.sin(ang), z = A * Math.cos(ang), sc = F / (F - z);
          sY[j * AN + a] = mid + bend + y * sc;
          sZ[j * AN + a] = z;
          sR[j * AN + a] = tube * sc;
        }
      }

      // the strands: shaded tubes, measured across their path so steep stretches stay whole
      for (let j = 0; j < 2; j++) {
        const o = j * AN;
        for (let a = 0; a < AN; a++) {
          const yc = sY[o + a], z = sZ[o + a], rt = sR[o + a], fade = cFade[a];
          if (fade < 0.02) continue;
          const slope = (sY[o + Math.min(AN - 1, a + 1)] - sY[o + Math.max(0, a - 1)]) / (a > 0 && a < AN - 1 ? 2 : 1);
          const k = Math.sqrt(1 + slope * slope), h = rt * k;
          const px = (xxX - slope * axX) / k, py = (xxY - slope * axY) / k; // across the strand, in the screen plane
          const fog = 0.4 + 0.6 * (0.5 + 0.5 * z / Rmax); // farther is paler
          // cells are counted from the strand's own centre and drawn at their true offset, so the strand
          // glides instead of snapping from cell to cell, and its shading doesn't flicker as it moves
          const yr = Math.round(yc), K = Math.ceil(h);
          for (let kk = -K; kk <= K; kk++) {
            const x = yr + kk, edge = clamp(0, 1, h - Math.abs(kk) + 0.5); // outermost cells fade in as it thickens
            if (x < 0 || x >= XN || edge <= 0) continue;
            const n = clamp(-1, 1, kk / h), w = Math.sqrt(Math.max(0, 1 - n * n));
            const nx = px * n, ny = py * n, nz = w; // the tube's surface normal here
            const diff = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
            const spec = Math.pow(Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]), 8);
            const L = Math.min(1, (0.06 + 0.8 * Math.pow(diff, 1.25) + 0.75 * spec) * fog) * fade * edge; // a deeper shadow side, so it reads round
            const zs = z + rt * w, i = at(a, x);
            if (zs > zbuf[i]) { zbuf[i] = zs; lum[i] = L; kind[i] = 1; drawAt[i] = yc + kk; redc[i] = cLit[a] && L > 0.38 ? 1 : 0; }
            for (let da = -1; da <= 1; da++) {
              const aa = a + da;
              if (aa < 0 || aa >= AN) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const xx = x + dx;
                if (xx < 0 || xx >= XN) continue;
                const ii = at(aa, xx);
                if (zs > nearz[ii]) nearz[ii] = zs;
              }
            }
          }
        }
      }

      // the rungs — one per string — from strand to strand, through the axis
      const NS = STRINGS;
      for (let s = 0; s < NS; s++) {
        const a = Math.min(AN - 1, Math.floor(((s + 0.5) / NS) * AN));
        const fade = cFade[a];
        if (fade < 0.02) continue;
        const ya = sY[a], yb = sY[AN + a], za = sZ[a], zb = sZ[AN + a];
        const age = S.t - plucked[s], ring = age >= 0 ? Math.exp(-age * 2.6) * pluckVel[s] : 0;
        rungShift[a] = ring > 0.02 ? Math.sin(age * 58) * ring * cell * 0.4 : 0; // a plucked string shivers
        for (let x = Math.max(0, Math.ceil(Math.min(ya, yb))), x1 = Math.min(XN - 1, Math.floor(Math.max(ya, yb))); x <= x1; x++) {
          const t = yb === ya ? 0.5 : (x - ya) / (yb - ya);
          const z = za + (zb - za) * t, i = at(a, x);
          const L = Math.min(1, 0.12 + 0.5 * (0.5 + 0.5 * z / Rmax) + ring * 0.6) * fade; // brighter in front of the axis than behind it
          if (z > zbuf[i]) { zbuf[i] = z; lum[i] = L; kind[i] = 2; drawAt[i] = x; redc[i] = ring > 0.15 ? 1 : 0; }
        }
      }

      // write it out; anything just behind a nearer strand gives way, so the crossing reads
      const dim = 1 - S.scroll * 0.6;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c, kd = kind[i];
          if (!kd || nearz[i] > zbuf[i] + gap) continue;
          const L = lum[i];
          if (L < 0.06) continue;
          const a = UP ? r : c, shift = kd === 2 ? rungShift[a] * dpr : 0;
          const dy = scatter ? (hash(c, r) - 0.5) * scatter : 0;
          const x = UP ? ox + drawAt[i] * cs : ox + c * cs + shift;
          const y = UP ? oy + (r + dy) * cs + shift : oy + (drawAt[i] + dy) * cs;
          const red = redc[i] === 1;
          // the characters themselves are in perspective: larger in front, smaller behind
          const sz = cs * (0.72 + 0.4 * clamp(0, 1, 0.5 + 0.5 * zbuf[i] / Rmax)), inset = (cs - sz) / 2;
          let idx;
          if (kd === 1) {
            idx = Math.min(RAMP.length - 1, Math.floor(L * RAMP.length));
            ctx.globalAlpha = (0.18 + 0.82 * L) * dim;
            ctx.drawImage((red ? redSet : inkSet)[idx], x + inset, y + inset, sz, sz);
          } else {
            idx = 2;
            ctx.globalAlpha = (0.15 + 0.85 * L) * dim;
            ctx.drawImage(red ? redRung : inkRung, x + inset, y + inset, sz, sz);
          }
          ba.record(x / dpr, y / dpr, idx, ctx.globalAlpha, red);
        }
      }
      ctx.globalAlpha = 1;
    }

    /* ---- interaction ---- */
    const now = () => performance.now();
    let down = false, downX = 0, downY = 0, lastStrike = 0, lastString = -1, lx = 0, ly = 0, lt = 0;
    const active = (e) => S.scroll < 0.4 && !e.target.closest("a, button");
    const stringAt = (e) => clamp(0, STRINGS - 1, Math.floor(alongOf(e) * STRINGS));
    function strike(i, vel, delay = 0) {
      ripples.push({ u: (i + 0.5) / STRINGS, t0: S.t + delay, s: 0.25 + vel * 0.6 });
      plucked[i] = S.t + delay; pluckVel[i] = vel;
      if (ripples.length > 18) ripples.shift();
      lastStrike = now();
    }
    window.addEventListener("pointermove", (e) => {
      // how fast you move is how hard you pluck
      const dt = Math.max(8, e.timeStamp - lt), u = alongOf(e), du = lt ? u - (upright() ? ly / H : lx / W) : 0;
      const speed = (Math.hypot(e.clientX - lx, e.clientY - ly) / dt) * 1000;
      lx = e.clientX; ly = e.clientY; lt = e.timeStamp;
      const pyRows = acrossOf(e);
      const near = clamp(0, 1, 1.6 - Math.abs(pyRows) / band());
      S.muT = u;
      S.energyT = near * (0.75 + 0.25 * clamp(0, 1, speed / 1400)); // closeness sets the swell; speed only adds a little
      if (near > 0.3 && S.scroll < 0.4) S.spin = clamp(-8, 8, S.spin + du * 10 * near); // sweep along it and it turns with you
      S.lastMove = now();
      S.pullT = Math.abs(pyRows) < band() ? clamp(-band(), band(), pyRows) * 0.55 : 0;
      // sweeping across the wave plucks every string you pass over
      const i = stringAt(e);
      const onWave = near > 0.4 && S.scroll < 0.4 && !e.target.closest("a, button");
      if (onWave && lastString !== -1 && i !== lastString && now() - lastStrike > 28) {
        const dir = Math.sign(i - lastString);
        const vel = clamp(0.2, 1, 0.2 + speed / 2600) * (down ? 1.25 : 1);
        for (let k = lastString + dir, n = 0; n < 4 && (dir > 0 ? k <= i : k >= i); k += dir, n++) strike(k, Math.min(1, vel), n * 0.022);
      }
      lastString = onWave ? i : -1;
    });
    window.addEventListener("pointerdown", (e) => {
      if (!active(e)) return;
      down = true; downX = e.clientX; downY = e.clientY;
      if (e.pointerType !== "touch") { strike(stringAt(e), 0.95); lastString = stringAt(e); }
    });
    window.addEventListener("pointerup", (e) => {
      if (down && e.pointerType === "touch" && Math.hypot(e.clientX - downX, e.clientY - downY) < 10) strike(stringAt(e), 0.95);
      down = false;
    });
    document.addEventListener("pointerleave", () => { S.pullT = 0; S.energyT = 0; });

    const opacity = () => (ba.ok ? 1 : 1 - S.scroll);
    const hero = $(".hero");
    const controls = $(".controls");
    const controlsIn = { v: reduced ? 1 : 0 }; // faded in by the opening; the wave settings leave with the wave

    const api = {
      amp: (to, duration, delay = 0) => gsap.to(S, { amp: to, duration, delay, ease: "power2.inOut" }),
      showControls: (delay) => gsap.to(controlsIn, { v: 1, duration: 1.2, delay, ease: "power2.out" }),
      recolor,
      opacity,
      // one period of the wave under the pointer, normalised — this is the waveform you hear
      samples(n) {
        const out = new Float32Array(n), ar = Arows() || 1;
        for (let i = 0; i < n; i++) {
          const c = column(S.mu + (i / n - 0.5) * CYCLE);
          out[i] = (c.A * Math.sin(c.th) + c.bend) / ar;
        }
        return out;
      },
      get mu() { return S.mu; },
      get energy() { return S.energy; },
      get pull() { return S.pull; },
      get band() { return band(); },
      get level() { return S.amp * (1 - S.scroll); },
      // hand the first row of screens to the break-apart
      adopt: (row, imgs) => ba.adopt(row, imgs, [$(".reel__meta", row)]),
    };

    gsap.ticker.add((time, dt) => {
      const k = Math.min(0.05, dt / 1000);
      if (!reduced) { S.t += dt / 1000; S.phase += S.spin * k; }
      S.spin *= Math.exp(-k * 1.8);
      if (now() - S.lastMove > 1100) S.energyT = Math.min(S.energyT, 0.6); // resting nearby, it stays gently open
      S.mu += (S.muT - S.mu) * (1 - Math.exp(-k * 7));
      S.energy += (S.energyT - S.energy) * (1 - Math.exp(-k * 4));
      S.pullV += ((S.pullT - S.pull) * 30 - S.pullV * 7.5) * k;
      S.pull += S.pullV * k;
      while (ripples.length && S.t - ripples[0].t0 > 3.2) ripples.shift();
      const p = ba.ok ? ba.progress() : clamp(0, 1, window.scrollY / (H * 0.85));
      S.scroll = p;
      hero.style.opacity = clamp(0, 1, 1 - p * 4);
      controls.style.opacity = String(clamp(0, 1, 1 - (p - 0.2) * 4) * controlsIn.v);
      controls.style.pointerEvents = p > 0.4 ? "none" : "";
      if (!ba.frame(p)) {
        if (!ba.ok) canvas.style.opacity = opacity();
        draw();
      }
    });

    return api;
  }

  /* ---- sound: only the record player makes any (see player.js) ----------
     A browser lets a page make sound once you have clicked, tapped or
     pressed a key; this holds the audio context the player plays into.
     ------------------------------------------------------------------------ */
  function createSound() {
    const s = { live: false, ctx: null };
    s.start = () => { // must run inside a click / tap / key press
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!s.ctx && AC) s.ctx = new AC();
      if (!s.ctx) return;
      if (s.ctx.state === "suspended") s.ctx.resume();
      s.live = true;
    };
    document.addEventListener("visibilitychange", () => {
      if (!s.ctx) return;
      if (document.hidden) s.ctx.suspend();
      else if (s.live) s.ctx.resume();
    });
    return s;
  }

  /* ========================================================================
     Shared by the scrolling pages
     ======================================================================== */

  // day / night — one choice for the whole site
  function setupModes(onApply) {
    const modes = $$(".controls [data-mode]");
    const sync = () => modes.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === (currentTheme === "gofun" ? "day" : "night"))));
    sync();
    modes.forEach((b) => b.addEventListener("click", () => {
      const mode = b.dataset.mode;
      store.set("mode", mode);
      const apply = () => { setTheme(mode === "day" ? "gofun" : "sumi", 0); if (onApply) onApply(); sync(); };
      if (reduced) return apply();
      if (surfaceTo) return void surfaceTo(1, 0.45, () => { apply(); surfaceTo(0, 1.1); });
      gsap.timeline()
        .to(".wave", { opacity: 0, duration: 0.25, ease: "power1.in", onComplete: apply })
        .to(".wave", { opacity: 1, duration: 0.5, ease: "power1.out" });
    }));
  }

  function scrollBits() {
    // word-by-word ink-in
    $$("[data-words]").forEach((el) => {
      const words = el.textContent.trim().split(/\s+/);
      el.innerHTML = words.map((w) => `<span class="word">${w}</span>`).join(" ");
      if (!reduced) {
        gsap.fromTo($$(".word", el), { opacity: 0.15 }, {
          opacity: 1, stagger: 0.1, ease: "none",
          scrollTrigger: { trigger: el, start: "top 80%", end: "clamp(bottom 55%)", scrub: true }, // clamp: finishes even near the page end
        });
      }
    });

    // galleries that scroll sideways — pinned on desktop, swiped on phones
    gsap.matchMedia().add("(min-width: 800px)", () => {
      if (reduced) return;
      $$("[data-hscroll]").forEach((sec) => {
        sec.classList.add("is-pinned");
        const track = $(".hscroll__track", sec);
        const bar = $(".hscroll__progress b", sec);
        const dist = () => track.scrollWidth - window.innerWidth;
        gsap.to(track, {
          x: () => -dist(),
          ease: "none",
          scrollTrigger: {
            trigger: sec, start: "top top", end: () => "+=" + dist(),
            pin: true, scrub: 0.8, invalidateOnRefresh: true,
            onUpdate: (self) => bar && (bar.style.transform = `scaleX(${self.progress})`),
          },
        });
      });
      return () => $$("[data-hscroll]").forEach((sec) => sec.classList.remove("is-pinned"));
    });

    // every screen decodes out of characters as it comes into view
    const decoders = new Map($$(".shot img, .screens img, .anno__phone img, .crate__card img").map((img) => [img, makeDecoder(img)]));
    const dio = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        dio.unobserve(en.target);
        const d = decoders.get($("img", en.target));
        if (d) d.reveal(0, 1.1); // other prints (the About photographs) run their own decoders
      });
    }, { threshold: 0.25 });
    $$(".decode").forEach((w) => dio.observe(w));

    if (!reduced) {
      gsap.set("[data-reveal]", { opacity: 0, y: 24 });
      const show = (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.2, ease: "expo.out", stagger: 0.08, overwrite: true });
      ScrollTrigger.batch("[data-reveal]", { start: "top 92%", once: true, onEnter: show, onEnterBack: show });
    }

    $$("[data-anno]").forEach((a) => {
      if (reduced) return a.classList.add("is-in");
      ScrollTrigger.create({ trigger: a, start: "top 65%", once: true, onEnter: () => a.classList.add("is-in") });
    });

    // recordings load and play only while on screen
    const vio = new IntersectionObserver((entries) => {
      entries.forEach(({ target: v, isIntersecting }) => {
        if (isIntersecting) {
          if (!v.src && v.dataset.src) v.src = v.dataset.src;
          if (!reduced) v.play().catch(() => {});
        } else v.pause();
      });
    }, { threshold: 0.3 });
    $$("video[data-src]").forEach((v) => {
      if (!v.closest(".ring")) vio.observe(v);
      v.addEventListener("playing", () => v.parentElement.classList.add("is-playing"));
    });

    window.scrollTo(0, 0);
    fontsReady.then(() => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      const target = location.hash && $(location.hash);
      if (target) scrollToTarget(target, true);
    });
  }

  /* ---- films (Cue): each decodes out of characters on arrival, then the recording takes
     over (scrollBits loads and plays it while it's on screen). Click a film to hear it;
     only one plays its sound at a time. ---- */
  function setupFilms() {
    const items = $$(".films__item");
    if (!items.length) return;
    const films = items.map((item) => ({ item, frame: $(".thumb", item), v: $("video", item), btn: $(".films__sound", item) }));
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      const f = films.find((x) => x.frame === en.target);
      const done = () => f.frame.classList.add("is-decoded");
      const r = f.decoder.reveal(0, 1.1);
      r ? r.then(done) : done();
    }), { threshold: 0.25 });
    films.forEach((f) => {
      f.decoder = makeDecoder($("img", f.frame));
      io.observe(f.frame);
      const hear = (on) => {
        f.v.muted = !on;
        f.btn.setAttribute("aria-pressed", String(on));
      };
      f.item.addEventListener("click", () => {
        const on = f.v.muted;
        films.forEach((o) => o !== f && (o.v.muted = true, o.btn.setAttribute("aria-pressed", "false")));
        hear(on);
        if (on) {
          if (!f.v.src) f.v.src = f.v.dataset.src;
          f.frame.classList.add("is-decoded");
          f.v.play().catch(() => {});
        }
      });
    });
  }

  // screens take on their colour as they reach the middle of the view (or when touched)
  function colorFocus() {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => en.target.classList.toggle("is-color", en.isIntersecting)),
      { rootMargin: "-28% -22% -28% -22%" }
    );
    $$(".proj .decode, .proj .thumb, .proj .film__media").filter((el) => !el.closest(".crate")).forEach((el) => io.observe(el));
  }

  /* ---- a crate of screens you flip through: the front entry tips forward
     out of the way and the next rises into colour, like thumbing through
     records. The caption follows the entry in front. ---- */
  function setupCrates() {
    $$("[data-crate]").forEach((sec) => {
      const cards = $$(".crate__card", sec), n = cards.length;
      const day = $(".crate__day", sec), ttl = $(".crate__title", sec), txt = $(".crate__text", sec);
      const count = $(".crate__count > b", sec), bar = $(".crate__bar b", sec);
      let shown = 0;
      function caption(i) {
        if (i === shown) return;
        shown = i;
        const d = cards[i].dataset;
        day.textContent = d.day; ttl.textContent = d.title; txt.textContent = d.text;
        count.textContent = String(i + 1).padStart(2, "0");
        if (!reduced) gsap.fromTo([day, ttl, txt], { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.05, ease: "power2.out", overwrite: true });
      }
      function layout(p) {
        const s = p * (n - 1);
        cards.forEach((card, i) => {
          const d = i - s;
          let tf, op;
          if (d >= 0) { // waiting behind, stacked back and up
            tf = `translate3d(0, ${(-d * 26).toFixed(1)}px, ${(-d * 90).toFixed(1)}px) scale(${(1 - d * 0.04).toFixed(3)})`;
            op = d > 3 ? 0 : 1 - d * 0.22;
          } else { // tipping forward, out of the way
            const k = Math.min(1, -d);
            tf = `translate3d(0, ${(k * 16).toFixed(1)}%, ${(k * 140).toFixed(1)}px) rotateX(${(-k * 78).toFixed(1)}deg)`;
            op = 1 - k * 1.3;
          }
          card.style.transform = tf;
          card.style.opacity = Math.max(0, op).toFixed(3);
          card.style.zIndex = String(100 - i);
          card.classList.toggle("is-front", Math.abs(d) < 0.5);
        });
        caption(clamp(0, n - 1, Math.round(s)));
        if (bar) bar.style.transform = `scaleX(${p})`;
      }
      layout(0);
      if (reduced) return;
      const st = { p: 0 };
      gsap.to(st, {
        p: 1, ease: "none",
        onUpdate: () => layout(st.p),
        scrollTrigger: { trigger: sec, start: "top top", end: () => "+=" + window.innerHeight * (n - 1) * 0.75, pin: true, scrub: 0.6, invalidateOnRefresh: true },
      });
    });
  }

  /* ---- a ring of phones: scrolling turns it, bringing each screen to the
     front in colour while the others recede and dim ---- */
  function setupRing() {
    $$("[data-ring]").forEach((sec) => {
      const spin = $(".ring__spin", sec), items = $$(".ring__item", sec), n = items.length, step = n <= 6 ? 60 : 360 / n;
      const unique = +sec.dataset.ringUnique || n; // a short set is looped round the ring; scrolling turns through it once
      const videos = items.map((it) => $("video", it));
      const st = { p: 0 };
      let R = 0;
      const measure = () => { R = spin.offsetWidth * (window.innerWidth < 800 ? 1.35 : 1.6); };
      function layout(p) {
        const box = sec.getBoundingClientRect(), inView = box.bottom > 0 && box.top < window.innerHeight;
        const rot = -p * step * (unique - 1);
        spin.style.transform = `translateZ(${(-R).toFixed(1)}px) rotateX(-4deg) rotateY(${rot.toFixed(2)}deg)`;
        items.forEach((it, i) => {
          const a = i * step;
          const face = Math.cos(((a + rot) * Math.PI) / 180); // 1 = facing you
          it.style.transform = `rotateY(${a}deg) translateZ(${R.toFixed(1)}px)`;
          it.style.opacity = face < -0.1 ? "0" : (0.35 + 0.65 * Math.max(0, face)).toFixed(3);
          it.classList.toggle("is-front", face > 0.97);
          // only the recording facing you plays
          const v = videos[i];
          if (v) {
            if (inView && face > 0.6 && !reduced) { if (!v.src) v.src = v.dataset.src; if (v.paused) v.play().catch(() => {}); }
            else if (!v.paused) v.pause();
          }
        });
      }
      measure();
      layout(0);
      window.addEventListener("resize", () => { measure(); layout(st.p); });
      // start or stop the front recording as the ring comes and goes
      ScrollTrigger.create({ trigger: sec, start: "top bottom", end: "bottom top", onToggle: () => layout(st.p) });
      if (reduced) return;
      gsap.to(st, {
        p: 1, ease: "none",
        onUpdate: () => layout(st.p),
        scrollTrigger: {
          trigger: sec, start: "top top", end: () => "+=" + window.innerHeight * (unique - 1) * 0.45,
          pin: true, scrub: 0.7, invalidateOnRefresh: true,
          snap: { snapTo: 1 / (unique - 1), duration: { min: 0.25, max: 0.7 }, delay: 0.08, ease: "power2.inOut" }, // always settle on a phone facing you
        },
      });
    });
  }

  /* ========================================================================
     ABOUT
     ======================================================================== */
  function initScrollPage() {
    startLenis();
    window.scrollTo(0, 0);
    openAbout().then((ok) => {
      if (!ok) { openTree(); return loaded(); }
      scrollBits();
      setupPhotos(true);
    });
  }
  // no WebGL2: the tree is written in characters, and so are the photographs as they arrive
  function openTree() {
    const canvas = $(".blossom");
    const tree = canvas ? createBlossom(canvas) : null;
    setupModes(() => tree && tree.recolor());
    scrollBits();
    setupPhotos();
    if (!tree) return;
    const chrome = [".bar", ".about-hero__jp", ".about-hero__gloss"];
    if (reduced) return tree.grow(0);
    gsap.set(chrome, { opacity: 0 });
    fontsReady.then(() => {
      tree.grow(4.2);
      gsap.to(chrome, { opacity: 1, duration: 1.4, ease: "power2.out", stagger: 0.15, delay: 1.2 });
    });
  }

  /* ---- photographs: six prints on a wall, each decoding out of characters as it
     arrives. Click one and it opens on its own beside a few lines about the
     photographer, tuning in again; click anywhere or press Esc to put it back. ---- */
  function setupPhotos(afloat = false) { // afloat: they lie in the water (js/water.js), so there is nothing to draw here
    const prints = $$(".photos__print"), view = $(".photo-view");
    if (!prints.length || !view) return;
    const decoders = afloat ? [] : prints.map((p) => makeDecoder($("img", p)));
    const io = new IntersectionObserver((entries) => {
      entries.filter((en) => en.isIntersecting).forEach((en, k) => {
        io.unobserve(en.target);
        decoders[prints.indexOf(en.target)].reveal(k * 0.09, 1.1);
      });
    }, { threshold: 0.25 });
    if (!afloat) prints.forEach((p) => io.observe(p));

    const stage = $(".photo-view__stage", view), img = $("img", stage), lens = afloat ? { reveal: () => gsap.fromTo(img, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: "power1.out", overwrite: true }) } : makeDecoder(img);
    const jp = $(".photo-view__jp", view), [name, life] = $$(".photo-view__name span", view);
    const bio = $(".photo-view__bio", view), [workJp, work] = $$(".photo-view__work span", view);
    const close = $(".photo-view__close", view);
    let from = null;
    function open(p) {
      const d = p.dataset, src = $("img", p);
      from = p;
      stage.style.setProperty("--ar", p.style.getPropertyValue("--ar"));
      img.src = src.currentSrc || src.src;
      img.alt = src.alt;
      jp.textContent = d.jp; name.textContent = d.name; life.textContent = d.life;
      bio.textContent = d.bio; workJp.textContent = d.workJp; work.textContent = d.work;
      view.scrollTop = 0;
      view.classList.add("is-open");
      if (lenis) lenis.stop(); else root.style.overflow = "hidden";
      close.focus({ preventScroll: true });
      if (reduced) return;
      lens.reveal(0.12, 1);
      gsap.fromTo([jp, ...$(".photo-view__about", view).children], { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.8, stagger: 0.06, delay: 0.3, ease: "power2.out", overwrite: true });
    }
    function shut() {
      if (!view.classList.contains("is-open")) return;
      view.classList.remove("is-open");
      if (lenis) lenis.start(); else root.style.overflow = "";
      if (from) from.focus({ preventScroll: true });
    }
    prints.forEach((p) => p.addEventListener("click", () => open(p)));
    view.addEventListener("click", shut); // anywhere, the photograph included
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
  }

  /* ---- mono no aware ----------------------------------------------------
     A sakura bonsai written in characters: a shallow pot on the quiet line,
     a twisting trunk in the dense end of the ramp, and flat cloud-pads of
     blossom (花 and 桜 thinning to ・). It grows up out of the soil, then
     opens, and is never quite still: the pads breathe, the blossoms shimmer,
     and every few seconds a breeze crosses it from one side. A blossom about
     to let go flushes red; its petal stays red only while it falls — the one
     moment of colour is the moment of passing — then rests on the rim or the
     line below, drifts when the wind passes, and fades. Move through the
     branches to shake petals loose; click for a gust. The same tree grows on
     every visit.
     ------------------------------------------------------------------------ */
  function createBlossom(canvas) {
    const ctx = canvas.getContext("2d");
    const BLOOM = ["・", "ヽ", "花", "桜"];
    const S = { t: 0, reveal: 0, mx: -1e4, my: -1e4, energy: 0, lastMove: 0, gust: 0, dir: 1, visible: true, spawn: 0, G: 0, next: 3, auto: [], hist: [] };
    let W = 0, H = 0, dpr = 1, cell = 12, cols = 0, rows = 0, ground = 0, ink = "#fff", accent = "#f00", bg = "#000";
    let wood = [], bloom = [], pot = [], petals = [], pending = [], rim = { l: 0, r: 0, row: 0 }, colG = new Float32Array(0);
    const css = (n) => getComputedStyle(root).getPropertyValue(n).trim();
    const recolor = () => { ink = css("--ink"); accent = css("--accent"); bg = css("--bg"); };
    const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

    function grow() {
      const rnd = seeded(151);
      const N = cols * rows;
      const woodD = new Float32Array(N), woodG = new Float32Array(N).fill(9);
      const bloomD = new Float32Array(N), bloomG = new Float32Array(N).fill(9), phase = new Float32Array(N);
      const put = (c, r, arr, v, G, g) => {
        if (r < 0 || c < 0 || r >= rows || c >= cols) return;
        const i = r * cols + c;
        if (v > arr[i]) arr[i] = v;
        if (g < G[i]) G[i] = g;
      };
      // one tapered stroke; g is when it grows in (0 … ~1.4 of the reveal)
      const stroke = (x1, y1, x2, y2, w1, w2, g1, g2) => {
        const m = Math.max(w1, w2);
        const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1;
        for (let r = Math.floor(Math.min(y1, y2) - m); r <= Math.ceil(Math.max(y1, y2) + m); r++)
          for (let c = Math.floor(Math.min(x1, x2) - m); c <= Math.ceil(Math.max(x1, x2) + m); c++) {
            const t = clamp(0, 1, ((c - x1) * dx + (r - y1) * dy) / L2);
            const d = Math.hypot(c - (x1 + dx * t), r - (y1 + dy * t));
            const half = (w1 + (w2 - w1) * t) / 2 + 0.45;
            if (d < half) put(c, r, woodD, clamp(0.3, 1, 1 - (d / half) * 0.6), woodG, g1 + (g2 - g1) * t);
          }
      };
      // a cloud-pad: a few domed lobes with a flat underside, the way bonsai are pruned
      const pad = (x, y, w, h, g) => {
        const lobes = Math.max(3, Math.round(w / (h * 1.8))) + ((rnd() * 2) | 0), floor = y + h * 0.32, padPh = rnd() * 6.283;
        for (let k = 0; k < lobes; k++) {
          const u = k / (lobes - 1) - 0.5;
          const lx = x + u * w * 0.62 + (rnd() - 0.5) * w * 0.08;
          const ly = y - h * (0.18 - Math.abs(u) * 0.3) + (rnd() - 0.5) * h * 0.15;
          const rx = w * (0.26 + rnd() * 0.06), ry = h * (0.5 + rnd() * 0.12);
          for (let r = Math.floor(ly - ry - 1); r <= floor; r++)
            for (let c = Math.floor(lx - rx - 1); c <= lx + rx + 1; c++) {
              let v = (r - ly) / ry;
              if (v > 0) v *= 1.6;
              const val = 1 - Math.hypot((c - lx) / rx, v) + (rnd() - 0.5) * 0.4;
              if (val <= 0) continue;
              if (r >= 0 && c >= 0 && r < rows && c < cols && Math.min(1, val * 1.25) > bloomD[r * cols + c]) phase[r * cols + c] = padPh;
              put(c, r, bloomD, Math.min(1, val * 1.25), bloomG, g + 0.04 + rnd() * 0.42);
            }
        }
      };

      // fill the screen: from just under the bar down to the line, and out to the sides —
      // stopping short of 物の哀れ where it stands beside the tree
      const portrait = H > W * 1.2;
      const box = canvas.getBoundingClientRect(), jp = $(".about-hero__jp");
      const L0 = 2, R0 = portrait || !jp ? cols - 2 : Math.floor((jp.getBoundingClientRect().left - box.left) / cell) - 2;
      const avail = ground - Math.ceil((W < 800 ? 72 : 88) / cell); // rows between the bar and the line
      const Sy = (avail - 1.6) / 1.22;
      const Sx = Math.min((R0 - L0) / 1.48, Sy * 1.7); // horizontal reach: branch lengths, pad widths
      const Sm = Math.min(Sx, Sy); // thickness
      const Sp = Math.min(Sx * 1.35, Sy); // pad depth: a little deeper on a tall screen
      const potH = Math.max(3, Math.round(Sm * 0.12)), halfW = Math.round(Math.min(Sx * 0.3, Sy * 0.42));
      const crown = 0.2 * Sp;
      const TH = avail - 1.6 - potH - crown * 1.02; // the trunk takes whatever height is left
      const bx = (L0 + R0) / 2 + Sx * 0.24; // the canopy leans left, so centre it rather than the pot
      const cx = Math.round(bx - Sx * 0.08); // the trunk sits a little off-centre in its pot

      // the pot: a lipped rim, a body that tapers in, two small feet on the line
      pot = [];
      const rimRow = ground - 1 - potH;
      rim = { l: (cx - halfW - 1) * cell, r: (cx + halfW + 2) * cell, row: rimRow };
      for (let c = cx - halfW - 1; c <= cx + halfW + 1; c++) pot.push({ c, r: rimRow, k: 4, a: 0.8 });
      for (let j = 1; j < potH; j++) {
        const inset = Math.round((j / potH) * 1.6);
        for (let c = cx - halfW + inset; c <= cx + halfW - inset; c++) {
          const edge = c === cx - halfW + inset || c === cx + halfW - inset;
          pot.push({ c, r: rimRow + j, k: edge ? 4 : 2, a: edge ? 0.7 : 0.42 });
        }
      }
      for (const f of [cx - halfW + 3, cx + halfW - 5]) for (let c = f; c < f + 3; c++) pot.push({ c, r: ground - 1, k: 5, a: 0.7 });
      // moss at the foot of the trunk
      for (let c = Math.round(bx - Sm * 0.2); c <= bx + Sm * 0.18; c++) if (rnd() < 0.55) pot.push({ c, r: rimRow - 1, k: 0, a: 0.25 + rnd() * 0.2 });

      // the trunk: an S-curve, thick and flared at the base, tapering to an apex above its roots;
      // a tall screen gets a taller trunk with more bends
      const soil = rimRow - 0.6;
      const f = 1.8 * clamp(1, 1.6, TH / (0.9 * Sm));
      const tx = (t) => bx + Sx * 0.2 * (-Math.sin(f * Math.PI * t) * (1 - 0.4 * t) + Math.sin(f * Math.PI) * 0.6 * t);
      const ty = (t) => soil - TH * t;
      const w0 = Math.max(2.2, Sm * 0.12, TH * 0.065);
      const tw = (t) => w0 * (1 - 0.6 * t) * (1 + 0.8 * Math.exp(-t * 12));
      const tg = (t) => 0.06 + t * 0.56;
      const STEPS = 40;
      for (let k = 0; k < STEPS; k++) {
        const a = k / STEPS, b = (k + 1) / STEPS;
        stroke(tx(a), ty(a), tx(b), ty(b), tw(a), tw(b), tg(a), tg(b));
      }
      // surface roots, reaching along the soil
      stroke(bx, soil, bx - w0 * 1.5, soil + 0.2, w0 * 0.55, 0.6, 0.05, 0.12);
      stroke(bx, soil, bx + w0 * 1.1, soil + 0.2, w0 * 0.45, 0.6, 0.05, 0.12);

      // branches alternating left and right, shorter as they rise; each carries a pad.
      // more tiers when the trunk is tall, so the height is filled with blossom, not bare wood
      const n = clamp(4, 6, Math.round(TH / (Sm * 0.23)));
      for (let i = 0; i < n; i++) {
        const q = i / (n - 1);
        const L = { t: 0.24 + q * 0.58, side: i % 2 ? 1 : -1, len: 0.62 - q * 0.36, rise: -0.1 + q * 0.3, pw: 0.62 - q * 0.3, ph: 0.2 - q * 0.06 };
        const x0 = tx(L.t), y0 = ty(L.t), len = L.len * Sx, g0 = tg(L.t);
        const bxAt = (s) => x0 + L.side * len * s;
        const byAt = (s) => y0 - len * (L.rise * s - 0.08 * Math.sin(Math.PI * s) + 0.12 * s * s * s) * Math.min(1, Sm / Sx * 1.3);
        const bw = (s) => Math.max(0.7, tw(L.t) * 0.42 * (1 - s * 0.75));
        const bgAt = (s) => g0 + s * 0.26;
        for (let k = 0; k < 12; k++) {
          const a = k / 12, b = (k + 1) / 12;
          stroke(bxAt(a), byAt(a), bxAt(b), byAt(b), bw(a), bw(b), bgAt(a), bgAt(b));
        }
        // a few twigs up into the pad
        for (const s of [0.45, 0.72, 0.92]) {
          const ang = Math.PI / 2 - L.side * (0.5 + rnd() * 0.5), tl = Sm * (0.07 + rnd() * 0.05);
          stroke(bxAt(s), byAt(s), bxAt(s) + Math.cos(ang) * tl, byAt(s) - Math.sin(ang) * tl, 0.8, 0.5, bgAt(s), bgAt(s) + 0.08);
        }
        const ph = L.ph * Sp;
        pad(bxAt(0.62), byAt(0.62) - ph * 0.28, L.pw * Sx, ph, bgAt(0.62));
      }
      // the crown
      pad(tx(1), ty(1) - crown * 0.2, 0.4 * Sx, crown, tg(1));

      wood = []; bloom = []; pending = [];
      for (let i = 0; i < N; i++) {
        const c = i % cols, r = (i / cols) | 0, h = clamp(0, 1, (soil - r) / TH);
        const bd = bloomD[i], wd = woodD[i];
        if (bd > 0.1 && bd > wd * 0.8) bloom.push({ c, r, d: bd, h, o: bloomG[i], ph: phase[i] + (rnd() - 0.5) * 0.6, blush: 0, lost: -99 });
        else if (wd > 0.05 && r < rimRow) wood.push({ c, r, d: wd, h, g: woodG[i], k: clamp(3, 7, 3 + Math.floor(wd * 5 + (rnd() - 0.5) * 1.6)) });
      }
    }

    function layout() {
      const box = canvas.getBoundingClientRect();
      W = box.width; H = box.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cell = W < 800 ? 9 : 12;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      cols = Math.floor(W / cell);
      rows = Math.floor(H / cell);
      ground = Math.round(rows * (H > W * 1.2 ? 0.86 : 0.88)); // the line, just above the gloss
      grow();
    }

    // wind. Gusts come on their own every few seconds (and from your pointer) and travel
    // across the tree from the side they blow from, so the pads lean one after another.
    // colG[c] is the wind at column c right now; S.G is the wind at its source.
    const shape = (u) => (u <= 0 ? 0 : (u / 1.1) ** 2 * Math.exp(2 * (1 - u / 1.1))); // rises for ~1s, dies over ~3s
    function sampleG(tq) {
      const h = S.hist;
      if (!h.length || tq <= h[0]) return h[1] || 0;
      let lo = 0, hi = h.length / 2 - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (h[m * 2] <= tq) lo = m; else hi = m - 1; }
      return h[lo * 2 + 1];
    }
    function wind() {
      if (S.t > S.next && S.reveal > 1.2 && !reduced) {
        S.auto.push({ t0: S.t, amp: 0.35 + Math.random() * 0.45 });
        if (S.energy < 0.1) S.dir = Math.random() < 0.7 ? 1 : -1;
        S.next = S.t + 5 + Math.random() * 7;
      }
      S.auto = S.auto.filter((a) => S.t - a.t0 < 9);
      S.G = Math.min(1.2, S.gust + S.auto.reduce((sum, a) => sum + a.amp * shape(S.t - a.t0), 0));
      S.hist.push(S.t, S.G);
      while (S.hist.length > 4 && S.hist[0] < S.t - 2) S.hist.splice(0, 2);
      if (colG.length !== cols) colG = new Float32Array(cols);
      for (let c = 0; c < cols; c++) colG[c] = sampleG(S.t - (S.dir > 0 ? c / cols : 1 - c / cols) * 0.9);
    }

    // the trunk is stiff and only leans near the top; each pad breathes on its own phase and
    // gives more to the wind
    const woodX = (w) => (Math.sin(S.t * 0.8 + w.r * 0.15) * 0.7 + colG[w.c] * S.dir * 9) * w.h * w.h;
    const bloomX = (b) => (Math.sin(S.t * 0.8 + b.r * 0.15) * 0.7 + Math.sin(S.t * 1.3 + b.ph) * 1.2
      + colG[b.c] * S.dir * (9 + 3 * Math.sin(S.t * 7 + b.ph))) * (0.35 + 0.65 * b.h);
    const bloomY = (b) => Math.sin(S.t * 1.1 + b.ph * 1.3) * 0.9 + colG[b.c] * 1.5;

    // a blossom lets go of a petal, and stays a little dimmer for a while after
    function release(b) {
      petals.push({ x: b.c * cell + bloomX(b), y: b.r * cell + bloomY(b), vx: (Math.random() - 0.3) * 24, vy: 8 + Math.random() * 18,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 3.5, g: Math.random() < 0.5 ? 0 : 1, seed: Math.random() * 10, landed: 0, life: 1 });
      b.lost = S.t;
      if (petals.length > 480) petals.splice(0, petals.length - 480);
    }
    // shaken loose: straight away
    function let_go(n, near) {
      const pool = near ? bloom.filter((b) => Math.hypot(b.c * cell - S.mx, b.r * cell - S.my) < 90) : bloom;
      for (let k = 0; k < n && pool.length; k++) release(pool[(Math.random() * pool.length) | 0]);
    }
    // on its own: the blossom flushes red for a moment first, then lets go
    function blush(n) {
      for (let k = 0; k < n && bloom.length && pending.length < 60; k++) {
        const b = bloom[(Math.random() * bloom.length) | 0];
        if (b.blush || b.o > S.reveal) continue;
        b.blush = S.t;
        pending.push(b);
      }
    }

    function update(dt) {
      if (S.reveal < 1.25 || reduced) return;
      if (performance.now() - S.lastMove > 1000) S.energy += (0 - S.energy) * Math.min(1, dt * 3);
      S.gust *= Math.exp(-dt * 1.1);
      S.spawn += dt * (1.2 + S.energy * 20 + S.G * 10) * Math.max(1, bloom.length / 1500);
      const n = S.spawn | 0;
      if (n) { S.spawn -= n; if (S.energy > 0.2) let_go(n, true); else blush(n); }
      pending = pending.filter((b) => {
        if (S.t - b.blush < 0.9) return true;
        release(b);
        b.blush = 0;
        return false;
      });
      for (const p of petals) {
        if (!p.landed) {
          const wind = 14 + S.G * S.dir * 140 + Math.sin(S.t * 1.3 + p.seed) * 18;
          p.vx += (wind - p.vx) * Math.min(1, dt * 1.4);
          p.vy += (36 + Math.sin(S.t * 2 + p.seed) * 8 - p.vy) * Math.min(1, dt * 0.9);
          p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          // rest on the pot's rim if it's underneath, otherwise on the line
          const onPot = p.x + cell / 2 > rim.l && p.x + cell / 2 < rim.r && p.y < rim.row * cell;
          const floor = onPot ? (rim.row - 0.8) * cell + (p.seed % 1) * 3 : ground * cell - 2 + (p.seed % 1) * 8;
          if (p.y >= floor) { p.landed = S.t; p.y = floor; }
        } else {
          // fallen petals slide a little when the wind passes over them — off the rim, they fall again
          const g = colG[clamp(0, cols - 1, Math.floor((p.x + cell / 2) / cell))] || 0;
          p.x += g * S.dir * 22 * dt;
          p.rot += g * S.dir * 1.5 * dt;
          if (p.y < (ground - 1) * cell && (p.x + cell / 2 < rim.l || p.x + cell / 2 > rim.r)) p.landed = 0;
          else if (S.t - p.landed > 4) p.life -= dt * 0.35;
        }
      }
      petals = petals.filter((p) => p.life > 0 && p.x < W + 30);
    }

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (!cols) return;
      const cs = Math.ceil(cell * dpr), half = cs / 2;
      const inkW = glyphs(cs, ink), inkB = glyphs(cs, ink, BLOOM), redB = glyphs(cs, accent, BLOOM);
      // the quiet line the pot stands on — the same ー as the wave's silence
      ctx.globalAlpha = 0.28;
      for (let c = 0; c < cols; c++) ctx.drawImage(inkW[1], c * cs, ground * cs);
      // the pot, first
      const potIn = clamp(0, 1, S.reveal / 0.12);
      for (const q of pot) {
        ctx.globalAlpha = q.a * potIn;
        ctx.drawImage(inkW[q.k], q.c * cell * dpr, q.r * cs);
      }
      // the trunk rises out of the soil, the branches reach out from it
      for (const w of wood) {
        if (w.g > S.reveal) continue;
        ctx.globalAlpha = (0.35 + 0.65 * w.d) * clamp(0, 1, (S.reveal - w.g) * 12);
        ctx.drawImage(inkW[w.k], (w.c * cell + woodX(w)) * dpr, w.r * cs);
      }
      // then the pads open
      const R2 = 100 * 100;
      for (const b of bloom) {
        if (b.o > S.reveal) continue;
        const x = b.c * cell + bloomX(b), y = b.r * cell + bloomY(b);
        const near = S.energy > 0.05 ? Math.exp(-((x - S.mx) ** 2 + (y - S.my) ** 2) / R2) * S.energy : 0;
        // a slow shimmer through the pads, and a flutter wherever the wind is passing
        const lvl = b.d * 3.4 + near + Math.sin(S.t * 0.6 + b.ph * 3 + b.c * 0.21) * 0.45 + colG[b.c] * Math.sin(S.t * 10 + b.o * 60) * 1.1;
        const idx = clamp(0, 3, Math.floor(lvl));
        const k = b.blush ? clamp(0, 1, (S.t - b.blush) / 0.9) : 0; // flushing red, about to let go
        const base = (0.18 + 0.55 * b.d) * (1 - 0.55 * Math.exp(-(S.t - b.lost) / 2.5)) * clamp(0, 1, (S.reveal - b.o) * 6);
        const red = near > 0.35 || k > 0.25;
        ctx.globalAlpha = near > 0.35 ? 0.85 : base + (0.9 - base) * k;
        ctx.drawImage((red ? redB : inkB)[idx], x * dpr, y * dpr);
      }
      // petals: red while they fall, ink once they have landed, then gone
      for (const p of petals) {
        const falling = !p.landed;
        ctx.globalAlpha = (falling ? 0.9 : 0.55) * p.life;
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        ctx.setTransform(c, s, -s, c, p.x * dpr + half, p.y * dpr + half);
        ctx.drawImage((falling ? redB : inkB)[p.g], -half, -half);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
    }

    // interaction
    const hero = canvas.parentElement;
    let lx = 0, lt = 0;
    hero.addEventListener("pointermove", (e) => {
      const box = canvas.getBoundingClientRect();
      const x = e.clientX - box.left, y = e.clientY - box.top;
      const dt = Math.max(8, e.timeStamp - lt), speed = Math.abs(x - lx) / dt * 1000;
      if (Math.abs(x - lx) > 2) S.dir = Math.sign(x - lx);
      S.gust = Math.min(1, S.gust + speed / 9000);
      lx = x; lt = e.timeStamp;
      S.mx = x; S.my = y; S.energy = 1; S.lastMove = performance.now();
    });
    hero.addEventListener("pointerleave", () => (S.energy = 0));
    hero.addEventListener("pointerdown", (e) => {
      if (e.target.closest("a, button") || reduced) return;
      S.gust = 1;
      let_go(30, false);
    });
    new IntersectionObserver((es) => (S.visible = es[0].isIntersecting)).observe(hero);

    recolor();
    layout();
    window.addEventListener("resize", layout);
    fontsReady.then(() => layout()); // redraw once the Japanese font has arrived

    const controls = $(".controls");
    gsap.ticker.add((time, dt) => {
      if (controls) {
        const f = clamp(0, 1, 1 - window.scrollY / (window.innerHeight * 0.5));
        controls.style.opacity = f;
        controls.style.pointerEvents = f < 0.2 ? "none" : "";
      }
      if (!S.visible) return;
      if (!reduced) S.t += dt / 1000;
      wind();
      update(Math.min(0.05, dt / 1000));
      draw();
    });

    return {
      recolor: () => { recolor(); },
      grow: (duration) => (duration ? gsap.to(S, { reveal: 1.6, duration, ease: "sine.inOut" }) : (S.reveal = 1.6)),
    };
  }


  /* ========================================================================
     PROJECT PAGES — the name, written in characters, breaks apart into
     the key screens; then the story, in the home page's voice.
     ======================================================================== */
  function initProject() {
    startLenis();
    window.scrollTo(0, 0);
    const kind = $(".proj").dataset.object; // the project's own object; without WebGL2 the name and the screens stand on their own
    let able = false; try { able = !!document.createElement("canvas").getContext("webgl2"); } catch {}
    if (kind && !able) { setupModes(); return loaded(); }
    if (kind) return (kind === "pebbles" ? openPebbles() : kind === "journal" ? openJournal() : openDesk(kind)).catch((err) => { console.warn(kind + ": falling back —", err); root.classList.remove("has-stream"); setupModes(); }).then(loaded);
    openProject().then((ok) => { if (!ok) { openCharacters(); loaded(); } });
  }
  // no WebGL2: the name written in characters, breaking apart into a ring of phones
  function openCharacters() {
    const hero = $(".proj-hero");
    const field = createTitleField($(".wave"), hero.dataset.title, hero.dataset.jp);
    setupModes(() => field.recolor());

    // the title lands on the key screens (a row) or, on Cue, on the front phone of the ring
    const land = $(".proj-land") || $(".ring__item .ring__phone");
    const landImgs = $$(".thumb img", land);
    const landDecoders = landImgs.map(makeDecoder); // fallback if the break-apart can't run
    const others = $$(".ring__item:not(:first-child) .ring__phone"); // the rest of the ring fades in as the characters settle
    // on a ring, the landing finishes exactly as the ring locks in place
    const ring = land.closest(".ring");
    const endAt = ring ? () => (ring.closest(".pin-spacer") || ring).getBoundingClientRect().top + window.scrollY : null;
    field.adopt(land, landImgs, others, $$("video", land), endAt).then((ok) => {
      if (!ok) others.forEach((el) => (el.style.opacity = ""));
      if (ok) return;
      const io = new IntersectionObserver((es) => {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        landDecoders.forEach((d, i) => d.reveal(i * 0.07));
      }, { threshold: 0.2 });
      io.observe(land);
    });

    setupCrates();
    setupRing();
    setupFilms();
    scrollBits();
    colorFocus();

    const chrome = [".bar", ".proj-hero__title", ".proj-hero__hint"].filter((sel) => $(sel));
    if (reduced) { field.reveal(0); return; }
    gsap.set(chrome, { opacity: 0 });
    fontsReady.then(() => {
      field.reveal(1.8);
      gsap.to(chrome, { opacity: 1, duration: 1.2, ease: "power2.out", stagger: 0.1, delay: 0.8 });
      field.showControls(1.2);
    });
  }

  /* ---- the title field ---------------------------------------------------
     The project's name (and its Japanese word) drawn on the character grid.
     It tunes in on arrival, shimmers, and leans away from your pointer —
     the characters you touch turn red. Scrolling hands it to the break-apart.
     ------------------------------------------------------------------------ */
  function createTitleField(canvas, title, jp) {
    const ctx = canvas.getContext("2d");
    const S = { t: 0, reveal: 0, mx: -1e4, my: -1e4, energy: 0, energyT: 0, lastMove: 0 };
    let W = 0, H = 0, dpr = 1, cell = 13, cols = 0, rows = 0, cov = null, order = null, ink = "#fff", accent = "#f00", bg = "#000";
    const css = (n) => getComputedStyle(root).getPropertyValue(n).trim();
    const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
    const ba = createBreakApart({ ctx, canvas, W: () => W, H: () => H, dpr: () => dpr, cell: () => cell, colors: () => ({ ink, accent, bg }), time: () => S.t });
    const recolor = () => { ink = css("--ink"); accent = css("--accent"); bg = css("--bg"); ba.invalidate(); };

    function layout() {
      W = window.innerWidth; H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cell = W < 800 ? 9 : 13;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      cols = Math.floor(W / cell);
      rows = Math.floor(H / cell);
      // render the words at grid resolution; each cell's coverage becomes a character
      const oc = document.createElement("canvas");
      oc.width = cols; oc.height = rows;
      const o = oc.getContext("2d", { willReadFrequently: true });
      // one line if it stays large, otherwise break long names onto two lines
      const fit = (lines, cap) => {
        o.font = `400 100px "Instrument Serif", serif`;
        const widest = Math.max(...lines.map((l) => o.measureText(l).width));
        return Math.min(cap, (100 * cols * 0.84) / widest);
      };
      let lines = [title], size = fit(lines, rows * 0.36);
      if (size < rows * 0.26 && title.includes(" ")) {
        const two = title.split(" ");
        lines = [two.slice(0, Math.ceil(two.length / 2)).join(" "), two.slice(Math.ceil(two.length / 2)).join(" ")];
        size = fit(lines, rows * 0.3);
      }
      const lh = size * 0.92, js = Math.max(9, size * 0.34);
      const block = lines.length * lh + js * 1.3;
      let cy = rows * 0.44 - block / 2 + lh / 2;
      o.fillStyle = o.strokeStyle = "#fff";
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.font = `400 ${size}px "Instrument Serif", serif`;
      o.lineWidth = Math.max(0.6, size * 0.035);
      for (const l of lines) { o.fillText(l, cols / 2, cy); o.strokeText(l, cols / 2, cy); cy += lh; }
      o.font = `800 ${js}px "Shippori Mincho", serif`;
      o.fillText(jp, cols / 2, cy - lh / 2 + size * 0.5 + js * 0.75);
      const d = o.getImageData(0, 0, cols, rows).data;
      cov = new Float32Array(cols * rows);
      order = new Float32Array(cols * rows);
      for (let i = 0; i < cols * rows; i++) { cov[i] = d[i * 4 + 3] / 255; order[i] = Math.random(); }
      ba.invalidate();
    }

    function draw() {
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ba.reset();
      if (!cov) return;
      const cs = Math.ceil(cell * dpr), inkSet = glyphs(cs, ink), redSet = glyphs(cs, accent);
      const ox = (W - cols * cell) / 2, oy = (H - rows * cell) / 2;
      const tick = Math.floor(S.t * 12), R2 = 130 * 130;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c, I = cov[i];
          if (I < 0.08 || order[i] > S.reveal) continue;
          let x = ox + c * cell, y = oy + r * cell;
          const dx = x - S.mx, dy = y - S.my, d2 = dx * dx + dy * dy;
          const near = d2 < R2 * 5 ? Math.exp(-d2 / R2) * S.energy : 0;
          if (near > 0.01) { const len = Math.sqrt(d2) || 1; x += (dx / len) * near * 18; y += (dy / len) * near * 18; }
          let idx = Math.floor(I * 7.99 + 0.8 * Math.sin(S.t * 1.3 + hash(c, r) * 6.283) + near * 2);
          if (S.reveal < 1 && order[i] > S.reveal - 0.12) idx = (hash(c, r + tick) * 8) | 0; // still tuning in
          idx = clamp(0, 7, idx);
          const a = 0.25 + 0.75 * I, red = near > 0.35;
          ctx.globalAlpha = a;
          ctx.drawImage((red ? redSet : inkSet)[idx], x * dpr, y * dpr);
          ba.record(x, y, idx, a, red);
        }
      }
      ctx.globalAlpha = 1;
    }

    recolor();
    fontsReady.then(layout);
    window.addEventListener("resize", () => cov && layout());
    window.addEventListener("pointermove", (e) => { S.mx = e.clientX; S.my = e.clientY; S.energyT = 1; S.lastMove = performance.now(); });
    document.addEventListener("pointerleave", () => (S.energyT = 0));

    const hero = $(".proj-hero"), controls = $(".controls");
    const controlsIn = { v: reduced ? 1 : 0 };
    gsap.ticker.add((time, dt) => {
      if (!reduced) S.t += dt / 1000;
      if (performance.now() - S.lastMove > 1200) S.energyT = 0;
      S.energy += (S.energyT - S.energy) * 0.06;
      const p = ba.ok ? ba.progress() : clamp(0, 1, window.scrollY / (H * 0.85));
      hero.style.opacity = clamp(0, 1, 1 - p * 4);
      if (controls) {
        controls.style.opacity = String(clamp(0, 1, 1 - (p - 0.2) * 4) * controlsIn.v);
        controls.style.pointerEvents = p > 0.4 ? "none" : "";
      }
      if (!ba.frame(p)) {
        if (!ba.ok) canvas.style.opacity = 1 - p;
        draw();
      }
    });

    return {
      recolor,
      reveal: (duration) => (duration ? gsap.to(S, { reveal: 1, duration, ease: "power1.inOut" }) : (S.reveal = 1)),
      showControls: (delay) => gsap.to(controlsIn, { v: 1, duration: 1.2, delay, ease: "power2.out" }),
      adopt: (row, imgs, fades, followers, endAt) => ba.adopt(row, imgs, fades, followers, endAt),
    };
  }

  // everything above is ready: open the page
  if (page === "home") initHome();
  else if (page === "project") initProject();
  else initScrollPage();
})();
