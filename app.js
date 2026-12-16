(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const idle = (ms) => new Promise((r) => setTimeout(r, ms));

  // Connection / device hints used to decide whether to fetch the big model early
  const conn = navigator.connection || {};
  const saveData = !!conn.saveData || /^(slow-2g|2g|3g)$/.test(conn.effectiveType || "");
  const phone = !!(window.matchMedia && window.matchMedia("(pointer: coarse) and (max-width: 820px)").matches);
  const skipHeavy = saveData || phone;
  const reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // Hide an element; if that leaves its parent empty, hide the whole section too
  function hideItem(item) {
    if (!item || item.classList.contains("hidden")) return;
    item.classList.add("hidden");
    const parent = item.parentElement;
    if (!parent || parent === document.body) return;
    const allHidden = Array.from(parent.children).every((c) => c.classList.contains("hidden"));
    if (allHidden) hideItem(parent.closest(".block") || parent);
  }

  // ---------- Footer year ----------
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // ---------- Navigation ----------
  const navToggle = $("#navToggle");
  const navMenu = $("#navMenu");
  const dd = $(".dd");
  const ddBtn = $(".dd-btn");
  const isCollapsed = () => window.innerWidth <= 820;

  function setDropdown(open) {
    if (!dd || !ddBtn) return;
    dd.classList.toggle("open", open);
    ddBtn.setAttribute("aria-expanded", String(open));
  }
  function setMenu(open) {
    if (!navMenu || !navToggle) return;
    navMenu.classList.toggle("open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    root.classList.toggle("menu-open", open);
  }

  navToggle?.addEventListener("click", () => setMenu(!navMenu.classList.contains("open")));
  ddBtn?.addEventListener("click", (e) => {
    if (isCollapsed()) return; // sub-links are always visible in the mobile menu
    e.stopPropagation();
    setDropdown(!dd.classList.contains("open"));
  });
  // Hover support for mouse users on desktop
  let ddTimer;
  dd?.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse" || isCollapsed()) return;
    clearTimeout(ddTimer);
    setDropdown(true);
  });
  dd?.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse" || isCollapsed()) return;
    ddTimer = setTimeout(() => setDropdown(false), 160);
  });
  document.addEventListener("click", (e) => {
    if (dd && !dd.contains(e.target)) setDropdown(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (dd?.classList.contains("open")) { setDropdown(false); ddBtn.focus(); }
    else if (navMenu?.classList.contains("open")) { setMenu(false); navToggle.focus(); }
  });
  window.addEventListener("resize", () => {
    if (!isCollapsed()) setMenu(false);
    else setDropdown(false);
  });
  // Back/forward cache: make sure the mobile menu is closed when returning
  window.addEventListener("pageshow", () => { setMenu(false); setDropdown(false); });

  // Testing aid: add ?orient=0deg%2090deg%200deg to any page URL to override the orientation of every 3D model on it
  const orientOverride = new URLSearchParams(location.search).get("orient");
  if (orientOverride) $$("model-viewer").forEach((v) => v.setAttribute("orientation", orientOverride));

  // ---------- Homepage hero model: isometric start, one slow revolution, settle ----------
  const heroFig = $(".hero-model");
  const hero = $(".hero-stage model-viewer");
  if (hero) {
    const START = 45;      // isometric azimuth (degrees)
    const PHI = 54.74;     // isometric polar angle (degrees)
    const HOLD = 1000;     // ms to sit still before revolving
    const DUR = 20000;     // ms for one full revolution
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

    let raf = 0, last = 0, elapsed = 0, started = false, stopped = reduceMotion, inView = true;

    const setOrbit = (theta) => { hero.cameraOrbit = theta.toFixed(2) + "deg " + PHI + "deg auto"; };
    const stop = () => { stopped = true; cancelAnimationFrame(raf); raf = 0; };
    function frame(now) {
      raf = 0;
      if (stopped || !inView || document.hidden) { last = 0; return; }
      if (!last) last = now;
      elapsed += now - last;
      last = now;
      if (elapsed >= HOLD) {
        const p = Math.min(1, (elapsed - HOLD) / DUR);
        setOrbit(START + 360 * ease(p));
        if (p >= 1) {
          // 405deg and 45deg are the same view, so snapping back is invisible
          stopped = true;
          hero.cameraOrbit = START + "deg " + PHI + "deg auto";
          hero.jumpCameraToGoal();
          return;
        }
      }
      raf = requestAnimationFrame(frame);
    }
    const resume = () => { if (started && !stopped && inView && !document.hidden && !raf) { last = 0; raf = requestAnimationFrame(frame); } };

    hero.addEventListener("load", () => {
      started = true;
      resume();
      setTimeout(prefetchRest, 1500); // hero model is first; everything else follows
    }, { once: true });
    ["pointerdown", "wheel", "touchstart", "keydown"].forEach((ev) => hero.addEventListener(ev, stop, { passive: true }));
    hero.addEventListener("error", () => {
      heroFig?.remove();
      $(".hero-split")?.classList.add("solo");
    });
    const stage = $(".hero-stage");
    if (stage && "IntersectionObserver" in window) {
      new IntersectionObserver(([e]) => {
        inView = e.isIntersecting;
        if (inView) resume(); else { cancelAnimationFrame(raf); raf = 0; last = 0; }
      }).observe(stage);
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; last = 0; } else resume(); });
  }

  // After the hero model, quietly warm the browser cache with the other pages' models
  async function prefetchRest() {
    if (!heroFig || saveData) return;
    const list = (heroFig.dataset.prefetch || "").split(/\s+/).filter(Boolean);
    if (!skipHeavy) list.push(...(heroFig.dataset.prefetchHeavy || "").split(/\s+/).filter(Boolean));
    for (const url of list) {
      await idle(800);
      try { const r = await fetch(url, { priority: "low" }); await r.blob(); } catch (_) {}
    }
  }

  // ---------- 3D CAD viewers (per / frc pages) ----------
  // Jump-to-view offsets: each model can carry a data-view-offset (degrees) so Front/Side/Rear line up with
  // its own axes. Testing aid: add ?viewoff=95 to a page URL to try a different offset on every model.
  const viewOffOverride = parseFloat(new URLSearchParams(location.search).get("viewoff"));
  const viewOffset = (v) => (isNaN(viewOffOverride) ? parseFloat(v.dataset.viewOffset) || 0 : viewOffOverride);
  const ISO = "45deg 54.74deg"; // isometric: 45 degree azimuth, 35.26 degree elevation
  const DEFAULTS = {
    "camera-controls": "",
    "camera-orbit": ISO + " auto",
    "touch-action": "pan-y",
    "auto-rotate-delay": "3000",
    "rotation-per-second": "12deg",
    "interpolation-decay": "15",
    "orbit-sensitivity": "1.2",
    "min-camera-orbit": "-Infinity 0deg 5%",
    "max-camera-orbit": "Infinity 180deg 400%",
    "min-field-of-view": "8deg",
    "max-field-of-view": "75deg",
    "exposure": "1.05",
    "environment-image": "neutral",
    "interaction-prompt": "none",
    "loading": "eager",
    "reveal": "auto",
  };
  // Applied before the model-viewer module upgrades the elements
  $$("model-viewer.stacked").forEach((v) => {
    Object.keys(DEFAULTS).forEach((k) => { if (!v.hasAttribute(k)) v.setAttribute(k, DEFAULTS[k]); });
    if (v.classList.contains("is-active")) v.setAttribute("auto-rotate", "");
  });

  const groups = Array.from(new Set($$(".viewer").map((v) => v.dataset.group)));
  const rotateOn = {};
  const touchMode = {};
  const inView = {};
  groups.forEach((g) => { rotateOn[g] = true; touchMode[g] = false; });

  const viewers = (g) => $$(`model-viewer[data-group="${g}"]`);
  const activeViewer = (g) => $(`model-viewer[data-group="${g}"].is-active`);
  const helpEl = (g) => document.getElementById(g + "Help");
  const fsEnabled = document.fullscreenEnabled || document.webkitFullscreenEnabled;

  function updateRotateButton(g) {
    const b = $(`.tool[data-action="rotate"][data-group="${g}"]`);
    if (b) b.textContent = rotateOn[g] ? "Auto-rotate: on" : "Auto-rotate: off";
  }
  // Only the active, on-screen viewer is ever allowed to spin
  function syncRotate(g) {
    viewers(g).forEach((v) => v.removeAttribute("auto-rotate"));
    const v = activeViewer(g);
    if (v && rotateOn[g] && inView[g] !== false && !document.hidden) v.setAttribute("auto-rotate", "");
  }
  function stopRotate(g) {
    if (!rotateOn[g]) return;
    rotateOn[g] = false;
    syncRotate(g);
    updateRotateButton(g);
  }
  function dismissHelp(g) { helpEl(g)?.classList.add("dismissed"); }
  function ensureSrc(v) {
    const s = v.dataset.preloadSrc;
    if (s && !v.getAttribute("src")) v.setAttribute("src", s);
  }
  function whenSettled(v, timeout = 30000) {
    return new Promise((res) => {
      if (v.loaded === true) return res();
      const done = () => res();
      v.addEventListener("load", done, { once: true });
      v.addEventListener("error", done, { once: true });
      setTimeout(done, timeout);
    });
  }

  $$("model-viewer.stacked").forEach((viewer) => {
    const g = viewer.dataset.group;
    const errorBox = document.getElementById(g + "Error");
    const pbar = $(".progress", viewer);
    const fill = $(".progress i", viewer);
    const dot = $(`.load-dot[data-dot-for="${viewer.id}"]`);

    viewer.addEventListener("progress", (e) => {
      if (!pbar || !fill) return;
      const p = e.detail.totalProgress;
      fill.style.width = Math.round(p * 100) + "%";
      pbar.classList.toggle("hide", p === 1);
    });
    viewer.addEventListener("load", () => {
      dot?.classList.add("ready");
      if (viewer.classList.contains("is-active")) errorBox?.classList.add("hidden");
    });
    viewer.addEventListener("error", () => {
      dot?.classList.add("ready");
      // A model whose file is missing simply disappears; its tab is hidden too.
      const btn = $(`.model-btn[data-target="${viewer.id}"]`);
      btn?.classList.add("hidden");
      if (!viewer.classList.contains("is-active")) return;
      const next = $$(`.model-btn[data-group="${g}"]`).find((b) => !b.classList.contains("hidden"));
      if (next) next.click();
      else hideItem(viewer.closest(".block"));
    });
    viewer.addEventListener("pointerdown", () => { stopRotate(g); dismissHelp(g); });
    viewer.addEventListener("wheel", () => dismissHelp(g), { passive: true });
    viewer.addEventListener("contextmenu", (e) => e.preventDefault());
  });

  // Pause spinning whenever a viewer is off screen or the tab is hidden
  $$(".v-stage").forEach((stage) => {
    const g = stage.id.replace(/Stage$/, "");
    if (!("IntersectionObserver" in window)) return;
    new IntersectionObserver(([e]) => { inView[g] = e.isIntersecting; syncRotate(g); }).observe(stage);
  });
  document.addEventListener("visibilitychange", () => groups.forEach(syncRotate));

  if (groups.length) {
    // If the viewer library never loads (offline, blocked CDN), say so
    setTimeout(() => {
      if (window.customElements && !customElements.get("model-viewer")) {
        groups.forEach((g) => {
          const box = document.getElementById(g + "Error");
          if (!box) return;
          box.textContent = "The 3D viewer library could not be loaded. Check your internet connection and reload the page.";
          box.classList.remove("hidden");
        });
      }
    }, 8000);

    // Auto-hide the help overlay if nobody touches the viewer
    groups.forEach((g) => {
      const h = helpEl(g);
      if (h) setTimeout(() => h.classList.add("dismissed"), 9000);
    });
  }

  // Model switcher: stacked viewers, camera angle carried over, no src swapping
  $$(".model-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const g = btn.dataset.group;
      const cur = activeViewer(g);
      const next = document.getElementById(btn.dataset.target);
      if (!next || cur === next) return;

      ensureSrc(next);

      if (cur && typeof cur.getCameraOrbit === "function") {
        try {
          const o = cur.getCameraOrbit();
          next.cameraOrbit = ((o.theta * 180) / Math.PI).toFixed(1) + "deg " + ((o.phi * 180) / Math.PI).toFixed(1) + "deg auto";
          next.jumpCameraToGoal();
        } catch (_) {}
      }

      $$(".model-btn", btn.parentElement).forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-pressed", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");

      viewers(g).forEach((v) => v.classList.remove("is-active"));
      next.classList.add("is-active");
      syncRotate(g);
      const viewSel = $(`select[data-viewselect][data-group="${g}"]`);
      if (viewSel) viewSel.selectedIndex = 0;

      document.getElementById(g + "Error")?.classList.add("hidden");
      const label = document.getElementById(g + "Label");
      const desc = document.getElementById(g + "Desc");
      if (label) label.textContent = btn.dataset.label;
      if (desc) desc.textContent = btn.dataset.desc;
    });
  });

  // Toolbar buttons
  const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  $$('.tool[data-action="touch"]').forEach((b) => { b.hidden = !coarse; });
  $$('.tool[data-action="fullscreen"]').forEach((b) => { if (!fsEnabled) b.hidden = true; });

  $$(".tool[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const g = btn.dataset.group;
      const v = activeViewer(g);
      const action = btn.dataset.action;
      if (!v) return;

      if (action === "rotate") {
        rotateOn[g] = !rotateOn[g];
        syncRotate(g);
        updateRotateButton(g);
      } else if (action === "reset") {
        v.cameraOrbit = ISO + " auto";
        v.cameraTarget = "auto auto auto";
        v.fieldOfView = "auto";
        v.jumpCameraToGoal();
        const sel = $(`select[data-viewselect][data-group="${g}"]`);
        if (sel) sel.selectedIndex = 0;
      } else if (action === "fullscreen") {
        const stage = document.getElementById(g + "Stage");
        if (!stage) return;
        const isFs = document.fullscreenElement || document.webkitFullscreenElement;
        if (isFs) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else (stage.requestFullscreen || stage.webkitRequestFullscreen)?.call(stage);
      } else if (action === "touch") {
        // Touch devices: choose between scrolling the page and free orbiting
        touchMode[g] = !touchMode[g];
        viewers(g).forEach((x) => x.setAttribute("touch-action", touchMode[g] ? "none" : "pan-y"));
        btn.textContent = touchMode[g] ? "Touch: orbit" : "Touch: scroll";
      } else if (action === "help") {
        const h = helpEl(g);
        if (!h) return;
        h.classList.remove("dismissed");
        clearTimeout(h._t);
        h._t = setTimeout(() => h.classList.add("dismissed"), 6000);
      }
    });
  });

  // Jump-to-view dropdown (smoothly animated)
  $$("select[data-viewselect]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const g = sel.dataset.group;
      const v = activeViewer(g);
      if (!v || !sel.value) return;
      stopRotate(g);
      dismissHelp(g);
      const [az, pol] = sel.value.split(" ");
      const rel = sel.selectedOptions[0] && sel.selectedOptions[0].hasAttribute("data-rel");
      const theta = parseFloat(az) + (rel ? viewOffset(v) : 0);
      v.cameraTarget = "auto auto auto";
      v.cameraOrbit = theta.toFixed(1) + "deg " + pol + " auto";
    });
  });

  // ---------- Missing images simply disappear (and reappear automatically once the file exists) ----------
  $$("figure img, .media img").forEach((img) => {
    const miss = () => hideItem(img.closest("figure, .media"));
    img.addEventListener("error", miss);
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) miss();
  });

  // ---------- Videos: muted + looping, play only while visible ----------
  const videos = $$(".video-wrap video");
  videos.forEach((video) => {
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    ["muted", "loop", "playsinline"].forEach((a) => video.setAttribute(a, ""));
    video.removeAttribute("controls");
    video._vis = false;

    const miss = () => hideItem(video.closest("article") || video.closest(".video-wrap"));
    video.addEventListener("error", miss);
    // A <source> with only data-src fires a harmless "error" before it is given a src; only a real failed load counts
    $$("source", video).forEach((s) => s.addEventListener("error", () => { if (s.getAttribute("src")) miss(); }));

    const sync = () => {
      if (video._vis && !document.hidden) { const p = video.play(); if (p && p.catch) p.catch(() => {}); }
      else video.pause();
    };
    video._sync = sync;
    video.addEventListener("canplay", sync);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([e]) => { video._vis = e.isIntersecting; sync(); }, { threshold: 0.15 }).observe(video);
    } else {
      video._vis = true;
    }
  });
  document.addEventListener("visibilitychange", () => videos.forEach((v) => v._sync && v._sync()));

  // Lazy videos are fetched one at a time, only after the CAD models have finished
  async function loadLazyVideos() {
    for (const video of $$("video[data-lazy]")) {
      const srcEl = $("source[data-src]", video);
      if (!srcEl || srcEl.getAttribute("src")) continue;
      await new Promise((res) => {
        const done = () => res();
        video.addEventListener("canplaythrough", done, { once: true });
        video.addEventListener("error", done, { once: true });
        srcEl.addEventListener("error", done, { once: true });
        setTimeout(done, 20000);
        srcEl.src = srcEl.dataset.src;
        video.preload = "auto";
        video.load();
      });
      await idle(500);
    }
  }

  // ---------- Staged loading: active model first, then the rest, then videos ----------
  let videosStarted = false;
  const startVideos = () => { if (videosStarted) return; videosStarted = true; loadLazyVideos(); };

  async function stagedLoad() {
    await Promise.all($$("model-viewer.stacked.is-active").map((v) => whenSettled(v)));
    for (const v of $$("model-viewer.stacked:not(.is-active)")) {
      if (v.hasAttribute("data-heavy") && skipHeavy) {
        // Phones / data saver: this one loads when its tab is tapped
        $(`.load-dot[data-dot-for="${v.id}"]`)?.classList.add("ready");
        continue;
      }
      await idle(400);
      ensureSrc(v);
      await whenSettled(v);
    }
    await idle(600);
    startVideos();
  }

  if (groups.length) {
    stagedLoad();
    setTimeout(startVideos, 45000); // safety net on very slow connections
  } else if ($("video[data-lazy]")) {
    if (document.readyState === "complete") setTimeout(startVideos, 800);
    else window.addEventListener("load", () => setTimeout(startVideos, 800), { once: true });
  }
})();
