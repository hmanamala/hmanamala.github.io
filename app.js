// Mobile Navigation Toggle
const navToggle = document.getElementById("navToggle");
const navLinks = document.getElementById("navLinks");

if (navToggle && navLinks) {
  navToggle.addEventListener("click", () => {
    const isOpen = navLinks.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(isOpen));
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("open");
      navToggle.setAttribute("aria-expanded", "false");
    });
  });
}

// Footer Year
const yearEl = document.getElementById("year");
if (yearEl) {
  yearEl.textContent = new Date().getFullYear();
}

// Track auto-rotate preference per viewer group
const groupRotateState = {
  per: true,
  frc: true,
};

function getGroupViewers(group) {
  return Array.from(document.querySelectorAll(`model-viewer[data-group="${group}"]`));
}

function getActiveViewer(group) {
  return document.querySelector(`model-viewer[data-group="${group}"].is-active`);
}

function updateRotateButton(group) {
  const btn = document.querySelector(`.icon-btn[data-action="rotate"][data-group="${group}"]`);
  if (btn) {
    btn.textContent = groupRotateState[group] ? "Auto-Rotate: On" : "Auto-Rotate: Off";
  }
}

// Start loading background models in a group after the primary model finishes
function preloadBackgroundViewers(group) {
  getGroupViewers(group).forEach((viewer) => {
    const preloadSrc = viewer.dataset.preloadSrc;
    if (preloadSrc && !viewer.getAttribute("src")) {
      viewer.setAttribute("src", preloadSrc);
    }
  });
}

// Wire up each stacked <model-viewer>
document.querySelectorAll("model-viewer.stacked-viewer").forEach((viewer) => {
  const group = viewer.dataset.group;
  const errorBox = document.getElementById(`${group}Error`);
  const progressBar = viewer.querySelector(".progress-bar");
  const updateBar = viewer.querySelector(".update-bar");
  const dot = document.querySelector(`.load-dot[data-dot-for="${viewer.id}"]`);

  viewer.addEventListener("progress", (event) => {
    if (!progressBar || !updateBar) return;
    const progress = event.detail.totalProgress;
    updateBar.style.width = `${Math.round(progress * 100)}%`;
    if (progress === 1) {
      progressBar.classList.add("hide");
    } else {
      progressBar.classList.remove("hide");
    }
  });

  viewer.addEventListener("load", () => {
    if (dot) dot.classList.add("ready");
    if (viewer.classList.contains("is-active") && errorBox) {
      errorBox.classList.add("hidden");
    }
    // Once the primary model finishes loading, silently preload the rest in this group
    if (viewer.classList.contains("is-active")) {
      preloadBackgroundViewers(group);
    }
  });

  viewer.addEventListener("error", () => {
    if (dot) dot.classList.add("ready");
    if (!viewer.classList.contains("is-active") || !errorBox) return;
    const src = viewer.getAttribute("src") || viewer.dataset.preloadSrc || "model.glb";
    errorBox.innerHTML = `
      <strong>3D Model File Not Found</strong>
      <span>Check that this file exists in your repository:</span>
      <code>${src}</code>
    `;
    errorBox.classList.remove("hidden");
  });

  // Stop auto-rotate when the user manually grabs the model so it never fights the mouse
  viewer.addEventListener("pointerdown", () => {
    if (groupRotateState[group]) {
      groupRotateState[group] = false;
      getGroupViewers(group).forEach((v) => v.removeAttribute("auto-rotate"));
      updateRotateButton(group);
    }
  });

  // Prevent context menu from popping up when right-click panning
  viewer.addEventListener("contextmenu", (e) => e.preventDefault());
});

// Fallback: kick off PER background preloading after 2s even if primary load event was missed
setTimeout(() => preloadBackgroundViewers("per"), 2000);

// Seamless Model Switcher Tabs
document.querySelectorAll(".switch-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const group = btn.dataset.group;
    const targetId = btn.dataset.targetViewer;
    const newLabel = btn.dataset.label;
    const newDesc = btn.dataset.desc;

    const currentViewer = getActiveViewer(group);
    const nextViewer = document.getElementById(targetId);
    const errorBox = document.getElementById(`${group}Error`);
    const labelEl = document.getElementById(`${group}Label`);
    const descEl = document.getElementById(`${group}Desc`);

    if (!nextViewer || currentViewer === nextViewer) return;

    // Ensure target has started loading if user clicked before background preload triggered
    if (!nextViewer.getAttribute("src") && nextViewer.dataset.preloadSrc) {
      nextViewer.setAttribute("src", nextViewer.dataset.preloadSrc);
    }

    // Sync camera angle from current viewer to next viewer for an X-ray swap feel
    if (currentViewer && typeof currentViewer.getCameraOrbit === "function") {
      try {
        const orbit = currentViewer.getCameraOrbit();
        const thetaDeg = (orbit.theta * 180) / Math.PI;
        const phiDeg = (orbit.phi * 180) / Math.PI;
        nextViewer.cameraOrbit = `${thetaDeg.toFixed(1)}deg ${phiDeg.toFixed(1)}deg auto`;
        nextViewer.jumpCameraToGoal();
      } catch (_) {
        // Ignore if camera hasn't initialized yet
      }
    }

    // Update active tab styling
    const switcher = btn.closest(".switcher");
    switcher.querySelectorAll(".switch-btn").forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");

    // Swap active stacked viewer (instant crossfade)
    getGroupViewers(group).forEach((v) => {
      v.classList.remove("is-active");
      v.removeAttribute("auto-rotate");
    });
    nextViewer.classList.add("is-active");
    if (groupRotateState[group]) {
      nextViewer.setAttribute("auto-rotate", "");
    }

    if (errorBox) errorBox.classList.add("hidden");
    if (labelEl && newLabel) labelEl.textContent = newLabel;
    if (descEl && newDesc) descEl.textContent = newDesc;
  });
});

// Viewer Toolbar Actions (Auto-Rotate & Reset View)
document.querySelectorAll(".icon-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const action = btn.dataset.action;
    const group = btn.dataset.group;
    const activeViewer = getActiveViewer(group);
    if (!activeViewer) return;

    if (action === "rotate") {
      groupRotateState[group] = !groupRotateState[group];
      if (groupRotateState[group]) {
        activeViewer.setAttribute("auto-rotate", "");
      } else {
        activeViewer.removeAttribute("auto-rotate");
      }
      updateRotateButton(group);
    } else if (action === "reset") {
      activeViewer.cameraOrbit = "auto auto auto";
      activeViewer.cameraTarget = "auto auto auto";
      activeViewer.fieldOfView = "auto";
      activeViewer.jumpCameraToGoal();
    }
  });
});

// Graceful Fallback for Missing Images
document.querySelectorAll("img[data-placeholder-label]").forEach((img) => {
  const showFallback = () => {
    const label = img.dataset.placeholderLabel || img.getAttribute("src");
    const box = document.createElement("div");
    box.className = "img-fallback";
    box.innerHTML = `
      <span class="placeholder-code">${img.getAttribute("src")}</span>
      <span>${label.split("—")[1] ? label.split("—")[1].trim() : "Add image to assets/images/"}</span>
    `;
    img.replaceWith(box);
  };

  img.addEventListener("error", showFallback);
  if (img.complete && img.naturalWidth === 0) {
    showFallback();
  }
});

// Graceful Fallback for Missing Videos
document.querySelectorAll(".video-wrap video").forEach((video) => {
  const source = video.querySelector("source");
  const placeholder = video.parentElement.querySelector(".media-placeholder");
  const handleMissing = () => {
    if (placeholder) placeholder.classList.remove("hidden");
  };
  video.addEventListener("error", handleMissing);
  if (source) source.addEventListener("error", handleMissing);
});
