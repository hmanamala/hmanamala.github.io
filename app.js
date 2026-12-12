// ---------- Navigation ----------
const navToggle = document.getElementById("navToggle");
const navLinks = document.getElementById("navLinks");
if (navToggle && navLinks) {
  navToggle.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(open));
  });
  navLinks.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => {
      navLinks.classList.remove("open");
      navToggle.setAttribute("aria-expanded", "false");
    })
  );
}

const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

// Highlight the nav link for the section currently in view
const sectionLinks = new Map();
navLinks?.querySelectorAll('a[href^="#"]').forEach((a) => sectionLinks.set(a.getAttribute("href").slice(1), a));
if ("IntersectionObserver" in window) {
  const spy = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        const link = sectionLinks.get(e.target.id);
        if (link && e.isIntersecting) {
          sectionLinks.forEach((l) => l.classList.remove("current"));
          link.classList.add("current");
        }
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  sectionLinks.forEach((_, id) => {
    const el = document.getElementById(id);
    if (el) spy.observe(el);
  });
}

// ---------- 3D viewers ----------
const rotateOn = { per: true, frc: true };
const viewers = (g) => Array.from(document.querySelectorAll(`model-viewer[data-group="${g}"]`));
const activeViewer = (g) => document.querySelector(`model-viewer[data-group="${g}"].is-active`);
const helpEl = (g) => document.getElementById(`${g}Help`);

function updateRotateButton(g) {
  const b = document.querySelector(`.tool-btn[data-action="rotate"][data-group="${g}"]`);
  if (b) b.textContent = rotateOn[g] ? "Auto-rotate: on" : "Auto-rotate: off";
}

function stopRotate(g) {
  if (!rotateOn[g]) return;
  rotateOn[g] = false;
  viewers(g).forEach((v) => v.removeAttribute("auto-rotate"));
  updateRotateButton(g);
}

function dismissHelp(g) {
  const h = helpEl(g);
  if (h) h.classList.add("dismissed");
}

// Preload hidden sibling models once the primary model is ready
function preload(g) {
  viewers(g).forEach((v) => {
    const s = v.dataset.preloadSrc;
    if (s && !v.getAttribute("src")) v.setAttribute("src", s);
  });
}

document.querySelectorAll("model-viewer.stacked").forEach((viewer) => {
  const g = viewer.dataset.group;
  const errorBox = document.getElementById(`${g}Error`);
  const bar = viewer.querySelector(".progress");
  const fill = viewer.querySelector(".progress i");
  const dot = document.querySelector(`.load-dot[data-dot-for="${viewer.id}"]`);

  viewer.addEventListener("progress", (e) => {
    if (!bar || !fill) return;
    const p = e.detail.totalProgress;
    fill.style.width = `${Math.round(p * 100)}%`;
    bar.classList.toggle("hide", p === 1);
  });

  viewer.addEventListener("load", () => {
    if (dot) dot.classList.add("ready");
    if (viewer.classList.contains("is-active")) {
      errorBox?.classList.add("hidden");
      preload(g);
    }
  });

  viewer.addEventListener("error", () => {
    if (dot) dot.classList.add("ready");
    if (!viewer.classList.contains("is-active") || !errorBox) return;
    const src = viewer.getAttribute("src") || viewer.dataset.preloadSrc || "model.glb";
    errorBox.innerHTML = `<strong style="color:#fff">3D model file not found</strong><span>Check that this file exists in your repository:</span><code>${src}</code>`;
    errorBox.classList.remove("hidden");
  });

  // Auto-rotate never fights manual orbiting; first touch also hides the help overlay
  viewer.addEventListener("pointerdown", () => {
    stopRotate(g);
    dismissHelp(g);
  });
  viewer.addEventListener("wheel", () => dismissHelp(g), { passive: true });
  viewer.addEventListener("contextmenu", (e) => e.preventDefault());
});

// Fallback: start background preloading after 2s even if the load event was missed
setTimeout(() => {
  preload("per");
  preload("frc");
}, 2000);

// Tab switcher: stacked viewers, camera angle carried over, no src swapping
document.querySelectorAll(".switch-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const g = btn.dataset.group;
    const cur = activeViewer(g);
    const next = document.getElementById(btn.dataset.target);
    if (!next || cur === next) return;

    if (!next.getAttribute("src") && next.dataset.preloadSrc) next.setAttribute("src", next.dataset.preloadSrc);

    if (cur && typeof cur.getCameraOrbit === "function") {
      try {
        const o = cur.getCameraOrbit();
        next.cameraOrbit = `${((o.theta * 180) / Math.PI).toFixed(1)}deg ${((o.phi * 180) / Math.PI).toFixed(1)}deg auto`;
        next.jumpCameraToGoal();
      } catch (_) {}
    }

    btn.closest(".switcher").querySelectorAll(".switch-btn").forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");

    viewers(g).forEach((v) => {
      v.classList.remove("is-active");
      v.removeAttribute("auto-rotate");
    });
    next.classList.add("is-active");
    if (rotateOn[g]) next.setAttribute("auto-rotate", "");

    document.getElementById(`${g}Error`)?.classList.add("hidden");
    const label = document.getElementById(`${g}Label`);
    const desc = document.getElementById(`${g}Desc`);
    if (label) label.textContent = btn.dataset.label;
    if (desc) desc.textContent = btn.dataset.desc;
  });
});

// Toolbar actions
document.querySelectorAll(".tool-btn[data-action]").forEach((btn) => {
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
    } else if (action === "fullscreen") {
      const stage = document.getElementById(`${g}Stage`);
      if (document.fullscreenElement) document.exitFullscreen();
      else stage?.requestFullscreen?.();
    } else if (action === "help") {
      const h = helpEl(g);
      if (!h) return;
      h.classList.remove("dismissed");
      clearTimeout(h._t);
      h._t = setTimeout(() => h.classList.add("dismissed"), 6000);
    }
  });
});

// Preset camera angles (smoothly animated)
document.querySelectorAll(".tool-btn[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const g = btn.dataset.group;
    const v = activeViewer(g);
    if (!v) return;
    stopRotate(g);
    dismissHelp(g);
    v.cameraTarget = "auto auto auto";
    v.cameraOrbit = `${btn.dataset.view} auto`;
  });
});

// Hide the help overlay automatically after a few seconds if nobody touches the viewer
["per", "frc"].forEach((g) => {
  const h = helpEl(g);
  if (h) setTimeout(() => h.classList.add("dismissed"), 9000);
});

// ---------- Graceful fallbacks ----------
document.querySelectorAll("img[data-ph]").forEach((img) => {
  const show = () => {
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
  if (img.complete && img.naturalWidth === 0) show();
});

document.querySelectorAll(".video-wrap video").forEach((video) => {
  const ph = video.parentElement.querySelector(".placeholder");
  const missing = () => ph?.classList.remove("hidden");
  video.addEventListener("error", missing);
  video.querySelector("source")?.addEventListener("error", missing);
});
