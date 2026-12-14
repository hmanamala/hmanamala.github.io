(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;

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

  // ---------- 3D viewers ----------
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
    // Load immediately instead of waiting until the viewer scrolls into view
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
  groups.forEach((g) => { rotateOn[g] = true; touchMode[g] = false; });

  const viewers = (g) => $$(`model-viewer[data-group="${g}"]`);
  const activeViewer = (g) => $(`model-viewer[data-group="${g}"].is-active`);
  const helpEl = (g) => document.getElementById(g + "Help");
  const fsEnabled = document.fullscreenEnabled || document.webkitFullscreenEnabled;

  function updateRotateButton(g) {
    const b = $(`.tool[data-action="rotate"][data-group="${g}"]`);
    if (b) b.textContent = rotateOn[g] ? "Auto-rotate: on" : "Auto-rotate: off";
  }
  function stopRotate(g) {
    if (!rotateOn[g]) return;
    rotateOn[g] = false;
    viewers(g).forEach((v) => v.removeAttribute("auto-rotate"));
    updateRotateButton(g);
  }
  function dismissHelp(g) { helpEl(g)?.classList.add("dismissed"); }
  function preload(g) {
    viewers(g).forEach((v) => {
      const s = v.dataset.preloadSrc;
      if (s && !v.getAttribute("src")) v.setAttribute("src", s);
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
      if (!viewer.classList.contains("is-active") || !errorBox) return;
      const src = viewer.getAttribute("src") || viewer.dataset.preloadSrc || "model.glb";
      errorBox.textContent = "";
      const t = document.createElement("strong");
      t.textContent = "3D model could not be loaded";
      const s = document.createElement("span");
      s.textContent = "Check that this file exists in the repository and that your browser supports WebGL:";
      const c = document.createElement("code");
      c.textContent = src;
      errorBox.append(t, s, c);
      errorBox.classList.remove("hidden");
    });
    viewer.addEventListener("pointerdown", () => { stopRotate(g); dismissHelp(g); });
    viewer.addEventListener("wheel", () => dismissHelp(g), { passive: true });
    viewer.addEventListener("contextmenu", (e) => e.preventDefault());
  });

  if (groups.length) {
    // Preload every model in every group immediately on page load
    groups.forEach(preload);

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

      if (!next.getAttribute("src") && next.dataset.preloadSrc) next.setAttribute("src", next.dataset.preloadSrc);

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

      viewers(g).forEach((v) => { v.classList.remove("is-active"); v.removeAttribute("auto-rotate"); });
      next.classList.add("is-active");
      if (rotateOn[g]) next.setAttribute("auto-rotate", "");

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
        viewers(g).forEach((x) => x.removeAttribute("auto-rotate"));
        if (rotateOn[g]) v.setAttribute("auto-rotate", "");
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
      v.cameraTarget = "auto auto auto";
      v.cameraOrbit = sel.value + " auto";
    });
  });

  // ---------- Graceful fallbacks for missing media ----------
  $$("img[data-ph]").forEach((img) => {
    const show = () => {
      if (!img.isConnected) return;
      const box = document.createElement("div");
      box.className = "img-fallback";
      const code = document.createElement("span");
      code.className = "ph-code";
      code.textContent = img.getAttribute("src");
      const note = document.createElement("span");
      note.innerHTML = img.dataset.ph;
      box.append(code, note);
      img.replaceWith(box);
    };
    img.addEventListener("error", show);
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) show();
  });

  // ---------- Videos: muted, looping, autoplay ----------
  // Browsers only allow autoplay when the video is muted and inline.
  // Videos pause when scrolled out of view and resume when visible again.
  $$(".video-wrap video").forEach((video) => {
    const ph = $(".placeholder", video.parentElement);
    const missing = () => ph?.classList.remove("hidden");
    video.addEventListener("error", missing);
    $("source", video)?.addEventListener("error", missing);

    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.autoplay = true;
    video.playsInline = true;
    video.preload = "auto";
    ["muted", "loop", "autoplay", "playsinline"].forEach((a) => video.setAttribute(a, ""));
    video.removeAttribute("controls");

    const play = () => { const p = video.play(); if (p && p.catch) p.catch(() => {}); };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((en) => { if (en.isIntersecting) play(); else video.pause(); });
      }, { threshold: 0.15 }).observe(video);
    } else {
      play();
    }
    video.addEventListener("canplay", () => { if (!video.paused) return; const r = video.getBoundingClientRect(); if (r.bottom > 0 && r.top < window.innerHeight) play(); });
  });
})();
