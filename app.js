(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // ---------- Footer year ----------
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // ---------- Navigation: mobile menu + Projects dropdown ----------
  const navToggle = $("#navToggle");
  const navMenu = $("#navMenu");
  const projDD = $("#projDD");
  const projBtn = $("#projBtn");

  function setDropdown(open) {
    if (!projDD || !projBtn) return;
    projDD.classList.toggle("open", open);
    projBtn.setAttribute("aria-expanded", String(open));
  }
  function setMenu(open) {
    if (!navMenu || !navToggle) return;
    navMenu.classList.toggle("open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (!open) setDropdown(false);
  }

  navToggle?.addEventListener("click", () => setMenu(!navMenu.classList.contains("open")));
  projBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    setDropdown(!projDD.classList.contains("open"));
  });
  document.addEventListener("click", (e) => {
    if (projDD && !projDD.contains(e.target)) setDropdown(false);
    if (navMenu && navToggle && !navMenu.contains(e.target) && !navToggle.contains(e.target)) setMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (projDD?.classList.contains("open")) { setDropdown(false); projBtn.focus(); }
    else if (navMenu?.classList.contains("open")) { setMenu(false); navToggle.focus(); }
  });
  window.addEventListener("resize", () => { if (window.innerWidth > 820) setMenu(false); });

  // Plain nav links close the mobile menu
  $$('#navMenu a').forEach((a) => a.addEventListener("click", () => { setDropdown(false); setMenu(false); }));

  // Project dropdown links: open the matching accordion, then scroll to it
  function openProject(id) {
    const d = document.getElementById(id);
    if (!d || d.tagName !== "DETAILS") return false;
    d.open = true;
    setTimeout(() => d.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    return true;
  }
  $$("[data-open]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      openProject(a.dataset.open);
      try { history.replaceState(null, "", "#" + a.dataset.open); } catch (_) {}
    })
  );
  window.addEventListener("hashchange", () => openProject(location.hash.slice(1)));
  if (location.hash.startsWith("#p-")) setTimeout(() => openProject(location.hash.slice(1)), 200);

  // Active section highlight
  const spyLinks = new Map();
  $$('#navMenu a.nav-link[href^="#"]').forEach((a) => spyLinks.set(a.getAttribute("href").slice(1), a));
  if (projBtn) spyLinks.set("projects", projBtn);
  if ("IntersectionObserver" in window) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          const link = spyLinks.get(en.target.id);
          spyLinks.forEach((l) => l.classList.remove("current"));
          if (link) link.classList.add("current");
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    spyLinks.forEach((_, id) => { const el = document.getElementById(id); if (el) spy.observe(el); });
  }

  // Scroll progress line
  const bar = $("#progressLine");
  let ticking = false;
  function updateProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    if (bar) bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
    ticking = false;
  }
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(updateProgress); } }, { passive: true });
  updateProgress();

  // ---------- Tabs (racing section) ----------
  $$("[data-tabs]").forEach((list) => {
    const tabs = $$('[role="tab"]', list);
    const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
    function select(i, focus) {
      tabs.forEach((t, k) => {
        const on = k === i;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        if (panels[k]) panels[k].hidden = !on;
      });
      panels.forEach((p, k) => { if (p && k !== i) $$("video", p).forEach((v) => v.pause()); });
      if (focus) tabs[i].focus();
      tabs[i].scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => select(i));
      t.addEventListener("keydown", (e) => {
        let n = null;
        if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
        else if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") n = 0;
        else if (e.key === "End") n = tabs.length - 1;
        if (n !== null) { e.preventDefault(); select(n, true); }
      });
    });
    select(0);
  });

  // ---------- 3D viewers ----------
  const DEFAULTS = {
    "camera-controls": "",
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
  };
  // Set before the model-viewer module upgrades the elements
  $$("model-viewer.stacked").forEach((v) => {
    Object.keys(DEFAULTS).forEach((k) => { if (!v.hasAttribute(k)) v.setAttribute(k, DEFAULTS[k]); });
    if (v.classList.contains("is-active")) v.setAttribute("auto-rotate", "");
  });

  const rotateOn = { per: true, frc: true };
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
      if (viewer.classList.contains("is-active")) {
        errorBox?.classList.add("hidden");
        preload(g);
      }
    });
    viewer.addEventListener("error", () => {
      dot?.classList.add("ready");
      if (!viewer.classList.contains("is-active") || !errorBox) return;
      const src = viewer.getAttribute("src") || viewer.dataset.preloadSrc || "model.glb";
      errorBox.textContent = "";
      const t = document.createElement("strong");
      t.style.color = "#fff";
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

  // Fallback: preload siblings after 2s even if the load event was missed
  setTimeout(() => { preload("per"); preload("frc"); }, 2000);

  // If the model-viewer library never loads (offline, blocked CDN), say so
  setTimeout(() => {
    if (window.customElements && !customElements.get("model-viewer")) {
      ["per", "frc"].forEach((g) => {
        const box = document.getElementById(g + "Error");
        if (!box) return;
        box.textContent = "The 3D viewer library could not be loaded. Check your internet connection and reload the page.";
        box.classList.remove("hidden");
      });
    }
  }, 8000);

  // Model switcher: stacked viewers, camera angle carried over, no src swapping
  $$(".switch-btn").forEach((btn) => {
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

      $$(".switch-btn", btn.closest(".seg")).forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");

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
  const touchMode = { per: false, frc: false };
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
        v.cameraOrbit = "auto auto auto";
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

  // Auto-hide the help overlay if nobody touches the viewer
  ["per", "frc"].forEach((g) => {
    const h = helpEl(g);
    if (h) setTimeout(() => h.classList.add("dismissed"), 9000);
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

  $$(".video-wrap video").forEach((video) => {
    const ph = $(".placeholder", video.parentElement);
    const missing = () => ph?.classList.remove("hidden");
    video.addEventListener("error", missing);
    $("source", video)?.addEventListener("error", missing);
  });
})();
