// The 3D ledger: one column per month. The ghost box is the credit the borrower
// claimed in GSTR-3B; the solid brass block inside it is the part GSTR-2B backs.
// The empty space at the top of each ghost is unbacked credit.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function tokenColor(el, name) {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const x = c.getContext("2d");
  x.fillStyle = getComputedStyle(el).getPropertyValue(name).trim();
  x.fillRect(0, 0, 1, 1);
  const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

function build(fig) {
  const months = JSON.parse(fig.dataset.months);
  const stage = fig.querySelector(".ledger3d__stage");
  const labels = fig.querySelector(".ledger3d__labels");
  const pauseBtn = fig.querySelector(".ledger3d__pause");

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return; // no WebGL: the data table stays visible
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.prepend(renderer.domElement);
  fig.classList.add("is-3d");

  const ink = tokenColor(fig, "--color-ink");
  const ink2 = tokenColor(fig, "--color-ink-2");
  const brass = tokenColor(fig, "--color-accent");
  const warn = tokenColor(fig, "--color-error");
  const rule = tokenColor(fig, "--color-rule");
  const rule2 = tokenColor(fig, "--color-rule-2");
  const paper = tokenColor(fig, "--color-paper");

  const scene = new THREE.Scene();
  // Orthographic, not perspective: a bar nearer the camera must not look taller than it is.
  const VIEW = 7.4; // world units visible top to bottom
  const camera = new THREE.OrthographicCamera(-VIEW / 2, VIEW / 2, VIEW / 2, -VIEW / 2, 0.1, 100);
  camera.position.set(8.5, 6.2, 10.5);

  scene.add(new THREE.HemisphereLight(ink, paper, 1.1));
  const sun = new THREE.DirectionalLight(ink, 2.2);
  sun.position.set(5, 9, 7);
  scene.add(sun);

  const grid = new THREE.GridHelper(12, 12, rule2, rule);
  scene.add(grid);

  const max = Math.max(...months.map((m) => m.claimed));
  const H = 4.4, W = 0.72, gapX = 1.45;
  const x0 = -((months.length - 1) * gapX) / 2;
  const columns = [];

  // Heights are value / max * H from a zero base, so a bar twice as tall is twice the rupees.
  const step = [100000, 200000, 250000, 500000, 1000000, 2000000].find((s) => max / s <= 5) || 5000000;
  const ticks = [];
  for (let v = step; v <= max; v += step) {
    const y = (v / max) * H, xa = x0 - 0.5, xb = -x0 + 0.5, z = -0.75;
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(xa, y, z), new THREE.Vector3(xb, y, z)]);
    scene.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: rule2 })));
    const el = document.createElement("span");
    el.className = "tick";
    el.textContent = "Rs " + (v / 100000).toLocaleString("en-IN") + " L";
    labels.append(el);
    ticks.push({ el, p: new THREE.Vector3(xa, y, z) });
  }

  months.forEach((m, i) => {
    const x = x0 + i * gapX;
    const hc = (m.claimed / max) * H;
    const hb = (m.backed / max) * H;

    const backed = new THREE.Mesh(
      new THREE.BoxGeometry(W, hb, W),
      new THREE.MeshStandardMaterial({ color: brass, roughness: 0.42, metalness: 0.35 })
    );
    backed.geometry.translate(0, hb / 2, 0);
    backed.position.set(x, 0, 0);

    const ghostGeo = new THREE.BoxGeometry(W + 0.06, hc, W + 0.06);
    ghostGeo.translate(0, hc / 2, 0);
    const ghost = new THREE.Group();
    ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(ghostGeo), new THREE.LineBasicMaterial({ color: ink2 })));
    ghost.add(new THREE.Mesh(ghostGeo, new THREE.MeshBasicMaterial({ color: ink, transparent: true, opacity: 0.05, depthWrite: false })));
    ghost.position.set(x, 0, 0);

    // The unbacked credit as its own block on top of the brass: its height over the
    // brass height is exactly the % in the label (claimed - backed) / backed.
    const hg = hc - hb;
    const gapGeo = new THREE.BoxGeometry(W, Math.max(hg, 0.0001), W);
    gapGeo.translate(0, hg / 2, 0);
    const gap = new THREE.Mesh(gapGeo, new THREE.MeshStandardMaterial({ color: warn, roughness: 0.5, metalness: 0.1, transparent: true, opacity: 0.55 }));
    gap.position.set(x, hb, 0);

    scene.add(backed, gap, ghost);
    columns.push({ backed, gap, ghost, x, m, hb });

    const label = document.createElement("span");
    const gapPct = Math.round(((m.claimed - m.backed) / m.backed) * 100);
    label.textContent = `${m.label} +${gapPct}%`;
    if (gapPct > 10) label.className = "hot";
    labels.append(label);
    columns[i].labelEl = label;
  });

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.7, 0);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = 1.38;
  controls.autoRotateSpeed = 0.55;

  // Grow the columns once when the figure first appears.
  let grown = reduced ? 1 : 0, growStart = 0;
  const setGrowth = (t) => columns.forEach((c) => {
    const k = Math.max(t, 0.001);
    c.backed.scale.y = k; c.ghost.scale.y = k; c.gap.scale.y = k; c.gap.position.y = c.hb * k;
  });
  setGrowth(grown);

  // Legend items are toggles: hide or show claimed (outline + unbacked block) and backed.
  fig.querySelectorAll(".ledger3d__key button").forEach((b) => b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(on));
    const k = b.dataset.layer;
    columns.forEach((c) => {
      if (k === "claim") c.ghost.visible = on;
      if (k === "gap") c.gap.visible = on;
      if (k === "back") c.backed.visible = on;
    });
  }));

  const state = { seen: false, hover: false, focus: false, held: reduced };
  const sync = () => {
    controls.autoRotate = state.seen && !state.hover && !state.focus && !state.held;
    if (pauseBtn) pauseBtn.textContent = state.held ? "turn" : "pause";
  };
  pauseBtn?.addEventListener("click", () => { state.held = !state.held; sync(); });
  [["pointerenter", "hover", true], ["pointerleave", "hover", false], ["focusin", "focus", true], ["focusout", "focus", false]]
    .forEach(([t, k, v]) => fig.addEventListener(t, () => { state[k] = v; sync(); }));

  const v = new THREE.Vector3();
  function placeLabels(w, h) {
    columns.forEach((c) => {
      v.set(c.x, -0.05, 0.9).project(camera);
      c.labelEl.style.left = `${((v.x + 1) / 2) * w}px`;
      c.labelEl.style.top = `${((1 - v.y) / 2) * h + 6}px`;
    });
    ticks.forEach((t) => {
      v.copy(t.p).project(camera);
      // Sit on the line's near end, kept inside the chart.
      t.el.style.left = `${Math.min(Math.max(((v.x + 1) / 2) * w, 8), w - 60)}px`;
      t.el.style.top = `${((1 - v.y) / 2) * h}px`;
    });
  }

  let w = 0, h = 0;
  const resize = () => {
    w = stage.clientWidth; h = stage.clientHeight;
    renderer.setSize(w, h, false);
    const a = w / h;
    camera.left = (-VIEW * a) / 2; camera.right = (VIEW * a) / 2;
    camera.top = VIEW / 2; camera.bottom = -VIEW / 2;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  let raf = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (grown < 1) {
      if (!growStart) growStart = now;
      const t = Math.min((now - growStart) / 1100, 1);
      grown = 1 - Math.pow(1 - t, 3);
      setGrowth(grown);
    }
    controls.update();
    renderer.render(scene, camera);
    placeLabels(w, h);
  };
  new IntersectionObserver(([e]) => {
    state.seen = e.isIntersecting;
    sync();
    if (e.isIntersecting && !raf) raf = requestAnimationFrame(frame);
    if (!e.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(fig);
}

document.querySelectorAll(".ledger3d[data-months]").forEach(build);
