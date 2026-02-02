// avgVelocityEngine.js

import { formatNumber } from "../../utils/format.js";
import { getPyodide, ensureProblemModule } from "../engineUtils/pyodideRuntime.js";
import { createRafLoop } from "../engineUtils/rafLoop.js";
import { resolveDomTargets } from "../engineUtils/domUtils.js";
import { callSolve } from "../engineUtils/pythonInvoke.js";

let canvas = null;
let ctx = null;
let readoutEl = null;

let startBtnEl = null;
let pauseBtnEl = null;
let resetBtnEl = null;

let currentModuleName = null;
let currentOverrides = {};
let currentResult = null;

// Animation speed multiplier (1× by default)
let speedMultiplier = 1.0;

// Visual loop time (seconds). Separate from physical time.
let loopT = 0;

// Physical sim time in hours (derived from loop phase mapping)
let simHours = 0;

// NEW: stop after one full playthrough
let finishedOnce = false;

const DEFAULTS = {
  distance_km: 12.0,
  time_to_uni_min: 18.0,
  displacement_km: 10.3,
  angle_deg: 25.0,
  total_round_trip_h: 7.5,
};

// Practical animation pacing (seconds per phase)
const LOOP_SECONDS = 15;
const OUTBOUND_SEC = 6;
const DWELL_SEC = 2;
const RETURN_SEC = 6;

let controlsHooked = false;

/* =========================
   Shared RAF loop
   ========================= */

const raf = createRafLoop({
  onFrame: ({ dtSeconds }) => {
    // This engine’s “time model” is phase-based; dtSeconds only advances loopT.
    tickAdvance(dtSeconds);
    drawFrame();
    updateReadout();

    // Stop after one full run
    if (finishedOnce) {
      raf.stop();
    }
  },
});

/* =========================
   Utility
   ========================= */

function clamp01(x) {
  if (!Number.isFinite(x)) return 0;
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}

function round3(x) {
  const n = Number(x);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 1000) / 1000;
}

function fmt3(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return formatNumber(n, 3);
}

/* =========================
   DOM wiring
   ========================= */

const DOM_DEFAULTS = {
  canvasId: "avg-velocity-canvas",
  readoutId: "avg-velocity-readout",
  startBtnId: "avg-velocity-start-btn",
  pauseBtnId: "avg-velocity-pause-btn",
  resetBtnId: "avg-velocity-reset-btn",
};

function hookControlsOnce() {
  if (controlsHooked) return;
  controlsHooked = true;

  startBtnEl?.addEventListener("click", () => start());
  pauseBtnEl?.addEventListener("click", () => pause());
  resetBtnEl?.addEventListener("click", () => reset());
}

function ensureCanvasReady() {
  if (canvas && ctx) return true;

  const dom = resolveDomTargets({}, DOM_DEFAULTS);

  canvas = dom.canvasEl;
  readoutEl = dom.readoutEl;

  startBtnEl = dom.startBtnEl;
  pauseBtnEl = dom.pauseBtnEl;
  resetBtnEl = dom.resetBtnEl;

  if (canvas) ctx = canvas.getContext("2d");
  hookControlsOnce();

  return !!(canvas && ctx);
}

export async function initSimulation(opts) {
  const dom = resolveDomTargets(opts, DOM_DEFAULTS);

  canvas = dom.canvasEl;
  readoutEl = dom.readoutEl;

  startBtnEl = dom.startBtnEl;
  pauseBtnEl = dom.pauseBtnEl;
  resetBtnEl = dom.resetBtnEl;

  if (!canvas) {
    console.warn("[avgVelocityEngine] Canvas not found (#avg-velocity-canvas).");
    return;
  }

  ctx = canvas.getContext("2d");
  if (!ctx) {
    console.warn("[avgVelocityEngine] Could not get 2D context.");
    return;
  }

  hookControlsOnce();

  // Ensure Pyodide is ready (lazy init shared)
  await getPyodide();

  // Reset loop
  raf.stop();
  loopT = 0;
  simHours = 0;
  finishedOnce = false;

  drawFrame();
  updateReadout();

  console.log("[avgVelocityEngine] initSimulation loaded ✅");
}

/* =========================
   Engine interface
   ========================= */

export function isRunning() {
  return raf.isRunning();
}

export function getState() {
  return {
    t_hours: simHours,
    moduleName: currentModuleName,
    result: currentResult,
  };
}

export function setAnimationSpeed(mult) {
  const n = Number(mult);
  if (Number.isFinite(n) && n > 0) speedMultiplier = n;
}

export function getAnimationSpeed() {
  return speedMultiplier;
}

export async function jumpToTime(_t) {
  // Not used for this engine
}

/* =========================
   Start / Pause / Reset
   ========================= */

function start() {
  if (!ensureCanvasReady()) return;
  if (raf.isRunning()) return;

  // If already finished, restart from the beginning
  if (finishedOnce || loopT >= LOOP_SECONDS) {
    loopT = 0;
    simHours = 0;
    finishedOnce = false;
    drawFrame();
    updateReadout();
  }

  raf.resetTimestamp();
  raf.start();
}

function pause() {
  raf.stop();
}

function reset() {
  raf.stop();
  loopT = 0;
  simHours = 0;
  finishedOnce = false;

  drawFrame();
  updateReadout();
}

/* =========================
   Params + results
   ========================= */

function mergedParams(overrides) {
  const o = overrides || {};
  return {
    distance_km: Number(o.distance_km ?? DEFAULTS.distance_km),
    time_to_uni_min: Number(o.time_to_uni_min ?? DEFAULTS.time_to_uni_min),
    displacement_km: Number(o.displacement_km ?? DEFAULTS.displacement_km),
    angle_deg: Number(o.angle_deg ?? DEFAULTS.angle_deg),
    total_round_trip_h: Number(o.total_round_trip_h ?? DEFAULTS.total_round_trip_h),
  };
}

function toPythonParamDict(p) {
  return {
    distance: p.distance_km,
    time: p.time_to_uni_min,
    disp: p.displacement_km,
    angle: p.angle_deg,
    total_time: p.total_round_trip_h,
  };
}

function computeFallbackResult(p) {
  const time_hr = p.time_to_uni_min / 60.0;
  const avg_speed = p.distance_km / time_hr;

  const ang = (p.angle_deg * Math.PI) / 180.0;
  const vx = (p.displacement_km * Math.cos(ang)) / time_hr;
  const vy = -(p.displacement_km * Math.sin(ang)) / time_hr;
  const v_mag = Math.sqrt(vx * vx + vy * vy);

  const round_trip_distance = p.distance_km * 2;
  const avg_speed_round = round_trip_distance / p.total_round_trip_h;

  return {
    avg_speed,
    vx,
    vy,
    v_mag,
    angle: p.angle_deg,
    avg_speed_round,
  };
}

function normalizeResult(res, fallbackParams) {
  let out = res;

  if (out instanceof Map) out = Object.fromEntries(out.entries());
  if (Array.isArray(out) && out.length && Array.isArray(out[0]) && out[0].length === 2) {
    out = Object.fromEntries(out);
  }

  const fb = computeFallbackResult(fallbackParams);

  const safeNum = (v, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return n;
  };

  if (!out || typeof out !== "object") out = {};

  // Round stored results to 3 decimals so everything downstream is stable
  return {
    avg_speed: round3(safeNum(out.avg_speed, fb.avg_speed)),
    vx: round3(safeNum(out.vx, fb.vx)),
    vy: round3(safeNum(out.vy, fb.vy)),
    v_mag: round3(safeNum(out.v_mag, fb.v_mag)),
    angle: round3(safeNum(out.angle, fb.angle)),
    avg_speed_round: round3(safeNum(out.avg_speed_round, fb.avg_speed_round)),
  };
}

/* =========================
   Python invocation (shared runtime + shared helper)
   ========================= */

async function runPythonSolve(moduleName, uiParams) {
  const pyodide = await ensureProblemModule(moduleName);

  const p = mergedParams(uiParams);
  const pyDict = toPythonParamDict(p);

  // pythonInvoke.js handles import/reload + signature variation
  return await callSolve(pyodide, moduleName, pyDict, { fnName: "solve" });
}

/* =========================
   Loading problems
   ========================= */

export async function loadProblem(moduleName, overrides = {}) {
  currentModuleName = moduleName;
  currentOverrides = { ...overrides };

  ensureCanvasReady();

  const p = mergedParams(currentOverrides);

  let result = null;
  let pythonErr = null;

  try {
    result = await runPythonSolve(moduleName, p);
  } catch (e) {
    pythonErr = e;
    result = null;
  }

  currentResult = normalizeResult(result, p);

  // Reset and pause (no autoplay)
  raf.stop();
  loopT = 0;
  simHours = 0;
  finishedOnce = false;

  readoutEl?.classList.remove("hidden");

  drawFrame();
  updateReadout();

  if (pythonErr) {
    console.warn("[avgVelocityEngine] Python solve failed; using fallback result:", pythonErr);
  }
}

/* =========================
   Physical time helpers
   ========================= */

function getTotalHours() {
  const p = mergedParams(currentOverrides);
  const total = Number(p.total_round_trip_h);
  const t = Number.isFinite(total) && total > 0 ? total : DEFAULTS.total_round_trip_h;
  return t;
}

function getLegHours() {
  const p = mergedParams(currentOverrides);
  const out = Number(p.time_to_uni_min) / 60.0;
  return Number.isFinite(out) && out > 0 ? out : DEFAULTS.time_to_uni_min / 60.0;
}

function getDwellHours() {
  // total - outbound - return (return assumed equal to outbound)
  const total = getTotalHours();
  const leg = getLegHours();
  return Math.max(0, total - leg - leg);
}

/* =========================
   Animation timing (phase-based)
   ========================= */

function tickAdvance(dtSeconds) {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return;
  if (finishedOnce) return;

  // Advance WITHOUT modulo; clamp to end so it plays once
  loopT = loopT + dtSeconds * speedMultiplier;
  if (loopT >= LOOP_SECONDS) {
    loopT = LOOP_SECONDS;
    finishedOnce = true;
  }

  const outH = getLegHours();
  const dwellH = getDwellHours();
  const totalH = getTotalHours();

  if (loopT <= OUTBOUND_SEC) {
    const u = clamp01(loopT / OUTBOUND_SEC);
    simHours = u * outH;
  } else if (loopT <= OUTBOUND_SEC + DWELL_SEC) {
    const u = clamp01((loopT - OUTBOUND_SEC) / DWELL_SEC);
    simHours = outH + u * dwellH;
  } else {
    const u = clamp01((loopT - OUTBOUND_SEC - DWELL_SEC) / RETURN_SEC);
    simHours = outH + dwellH + u * outH;
  }

  // HARD CLAMP: never exceed total time
  if (Number.isFinite(totalH)) {
    if (simHours < 0) simHours = 0;
    if (simHours > totalH) simHours = totalH;
  }

  // If finished, snap exactly to total time
  if (finishedOnce && Number.isFinite(totalH)) {
    simHours = totalH;
  }

  // keep simHours nice at 3 decimals for display consistency
  simHours = round3(simHours);
}

/* =========================
   Geometry (world coords in km)
   ========================= */

function computeGeometry() {
  const p = mergedParams(currentOverrides);

  const road = p.distance_km;
  const disp = p.displacement_km;
  const ang = (p.angle_deg * Math.PI) / 180.0;

  // World convention: +x East, +y North
  const home = { x: 0, y: 0 };
  const uni = { x: disp * Math.cos(ang), y: -disp * Math.sin(ang) };

  // If road distance > displacement, bulge the curve to reflect the “extra path”
  const extra = Math.max(0, road - disp);

  const dx = uni.x - home.x;
  const dy = uni.y - home.y;
  const len = Math.max(1e-6, Math.sqrt(dx * dx + dy * dy));
  const px = -dy / len;
  const py = dx / len;

  const bulge = Math.max(0.8, extra * 0.9);

  const mid = {
    x: (home.x + uni.x) * 0.5 + px * bulge,
    y: (home.y + uni.y) * 0.5 + py * bulge,
  };

  return { home, mid, uni };
}

function bezier(p0, p1, p2, t) {
  const a = 1 - t;
  return {
    x: a * a * p0.x + 2 * a * t * p1.x + t * t * p2.x,
    y: a * a * p0.y + 2 * a * t * p1.y + t * t * p2.y,
  };
}

function bezierDeriv(p0, p1, p2, t) {
  // derivative of quadratic bezier
  return {
    x: 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
    y: 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
  };
}

/* =========================
   Transform + nice axes
   ========================= */

function niceStep(rawStep) {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1e-12))));
  const x = rawStep / pow;
  const base = x <= 1 ? 1 : x <= 2 ? 2 : x <= 5 ? 5 : 10;
  return base * pow;
}

function computeAxis(minVal, maxVal, targetTicks = 6) {
  const span = Math.max(1e-9, maxVal - minVal);
  const rawStep = span / targetTicks;
  const step = niceStep(rawStep);

  const niceMin = Math.floor(minVal / step) * step;
  const niceMax = Math.ceil(maxVal / step) * step;

  const ticks = [];
  for (let v = niceMin; v <= niceMax + step * 0.5; v += step) ticks.push(v);

  return { niceMin, niceMax, step, ticks };
}

function buildTransform(geom) {
  const pts = [geom.home, geom.mid, geom.uni];
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);

  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);

  const padWorldX = (maxX - minX) * 0.25 + 1.0;
  const padWorldY = (maxY - minY) * 0.25 + 1.0;

  minX -= padWorldX;
  maxX += padWorldX;
  minY -= padWorldY;
  maxY += padWorldY;

  const padPx = 55;
  const w = canvas.width - padPx * 2;
  const h = canvas.height - padPx * 2;

  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);

  const scale = Math.min(w / spanX, h / spanY);

  const toCanvas = (p) => ({
    x: padPx + (p.x - minX) * scale,
    y: canvas.height - (padPx + (p.y - minY) * scale),
  });

  return { minX, maxX, minY, maxY, scale, padPx, toCanvas };
}

function drawGridAndAxes(tr) {
  const { minX, maxX, minY, maxY, toCanvas } = tr;

  const ax = computeAxis(minX, maxX, 6);
  const ay = computeAxis(minY, maxY, 6);

  // "Grass" background gradient
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, "#d8f3dc");
  g.addColorStop(1, "#95d5b2");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // light grid
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(0,0,0,0.06)";

  for (const x of ax.ticks) {
    const p = toCanvas({ x, y: 0 });
    ctx.beginPath();
    ctx.moveTo(p.x, 0);
    ctx.lineTo(p.x, canvas.height);
    ctx.stroke();
  }

  for (const y of ay.ticks) {
    const p = toCanvas({ x: 0, y });
    ctx.beginPath();
    ctx.moveTo(0, p.y);
    ctx.lineTo(canvas.width, p.y);
    ctx.stroke();
  }

  // axes lines (only if within bounds)
  const x0In = 0 >= minX && 0 <= maxX;
  const y0In = 0 >= minY && 0 <= maxY;

  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 2;

  if (y0In) {
    const p = toCanvas({ x: 0, y: 0 });
    ctx.beginPath();
    ctx.moveTo(0, p.y);
    ctx.lineTo(canvas.width, p.y);
    ctx.stroke();
  }

  if (x0In) {
    const p = toCanvas({ x: 0, y: 0 });
    ctx.beginPath();
    ctx.moveTo(p.x, 0);
    ctx.lineTo(p.x, canvas.height);
    ctx.stroke();
  }

  // tick labels (keep simple, 1 decimal is fine for axes readability)
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.font = "12px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  const yLabelY = y0In ? toCanvas({ x: 0, y: 0 }).y + 6 : canvas.height - 18;
  for (const x of ax.ticks) {
    const p = toCanvas({ x, y: 0 });
    ctx.fillText(formatNumber(x, 1), p.x, yLabelY);
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const xLabelX = x0In ? toCanvas({ x: 0, y: 0 }).x - 6 : 42;
  for (const y of ay.ticks) {
    const p = toCanvas({ x: 0, y });
    ctx.fillText(formatNumber(y, 1), xLabelX, p.y);
  }
}

/* =========================
   Scene drawing (road + icons)
   ========================= */

function drawTree(x, y, s = 1) {
  // trunk
  ctx.fillStyle = "rgba(70, 45, 20, 0.9)";
  ctx.fillRect(x - 3 * s, y + 8 * s, 6 * s, 14 * s);

  // canopy
  ctx.fillStyle = "rgba(34, 139, 34, 0.9)";
  ctx.beginPath();
  ctx.arc(x, y, 14 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 10 * s, y + 6 * s, 12 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 10 * s, y + 6 * s, 12 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawHouse(x, y) {
  // base
  ctx.fillStyle = "#fefefe";
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(x - 18, y - 10, 36, 28);
  ctx.fill();
  ctx.stroke();

  // roof
  ctx.fillStyle = "#b23a48";
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 10);
  ctx.lineTo(x, y - 30);
  ctx.lineTo(x + 22, y - 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // door
  ctx.fillStyle = "#8d6e63";
  ctx.beginPath();
  ctx.rect(x - 5, y + 2, 10, 16);
  ctx.fill();
  ctx.stroke();
}

function drawCampus(x, y) {
  // building base
  ctx.fillStyle = "#e9ecef";
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(x - 24, y - 18, 48, 34);
  ctx.fill();
  ctx.stroke();

  // pillars
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 2;
  for (let i = -16; i <= 16; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y - 16);
    ctx.lineTo(x + i, y + 14);
    ctx.stroke();
  }

  // roof
  ctx.fillStyle = "#6c757d";
  ctx.beginPath();
  ctx.moveTo(x - 28, y - 18);
  ctx.lineTo(x, y - 34);
  ctx.lineTo(x + 28, y - 18);
  ctx.closePath();
  ctx.fill();
}

function drawRoad(homeC, midC, uniC) {
  // asphalt
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.strokeStyle = "rgba(20,20,20,0.55)";
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.moveTo(homeC.x, homeC.y);
  ctx.quadraticCurveTo(midC.x, midC.y, uniC.x, uniC.y);
  ctx.stroke();

  // shoulders
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 38;
  ctx.beginPath();
  ctx.moveTo(homeC.x, homeC.y);
  ctx.quadraticCurveTo(midC.x, midC.y, uniC.x, uniC.y);
  ctx.stroke();

  // re-stroke asphalt on top so shoulders are subtle
  ctx.strokeStyle = "rgba(35,35,35,0.70)";
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.moveTo(homeC.x, homeC.y);
  ctx.quadraticCurveTo(midC.x, midC.y, uniC.x, uniC.y);
  ctx.stroke();

  // dashed centerline
  ctx.strokeStyle = "rgba(255, 220, 80, 0.95)";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(homeC.x, homeC.y);
  ctx.quadraticCurveTo(midC.x, midC.y, uniC.x, uniC.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawCar(x, y, angleRad) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  // shadow
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(0, 10, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // body
  ctx.fillStyle = "#1f2937";
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-18, -10, 36, 20, 6);
  ctx.fill();
  ctx.stroke();

  // windows
  ctx.fillStyle = "rgba(180, 220, 255, 0.75)";
  ctx.beginPath();
  ctx.roundRect(-5, -6, 18, 8, 3);
  ctx.fill();

  // wheels
  ctx.fillStyle = "#0b0f14";
  ctx.beginPath();
  ctx.arc(-12, 10, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(12, 10, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/* =========================
   Frame render
   ========================= */

function drawFrame() {
  if (!ctx || !canvas) return;

  const geom = computeGeometry();
  const tr = buildTransform(geom);

  // Background grid + axes
  drawGridAndAxes(tr);

  // Position along curve based on loopT
  let pos = geom.home;
  let tan = { x: 1, y: 0 };

  if (loopT < OUTBOUND_SEC) {
    const u = clamp01(loopT / OUTBOUND_SEC);
    pos = bezier(geom.home, geom.mid, geom.uni, u);
    tan = bezierDeriv(geom.home, geom.mid, geom.uni, u);
  } else if (loopT < OUTBOUND_SEC + DWELL_SEC) {
    pos = geom.uni;
    tan = { x: 1, y: 0 };
  } else {
    const u = clamp01((loopT - OUTBOUND_SEC - DWELL_SEC) / RETURN_SEC);
    pos = bezier(geom.uni, geom.mid, geom.home, u);
    tan = bezierDeriv(geom.uni, geom.mid, geom.home, u);
  }

  const homeC = tr.toCanvas(geom.home);
  const midC = tr.toCanvas(geom.mid);
  const uniC = tr.toCanvas(geom.uni);
  const carC = tr.toCanvas(pos);

  // Decorative trees
  const wxSpan = tr.maxX - tr.minX;
  const wySpan = tr.maxY - tr.minY;

  const placeTree = (wx, wy, s) => {
    const pc = tr.toCanvas({ x: wx, y: wy });
    drawTree(pc.x, pc.y, s);
  };

  const yBottom = tr.minY + wySpan * 0.10;

  placeTree(tr.minX + wxSpan * 0.12, yBottom, 1.05);
  placeTree(tr.minX + wxSpan * 0.18, yBottom + wySpan * 0.05, 0.9);

  placeTree(tr.maxX - wxSpan * 0.18, yBottom, 1.0);
  placeTree(tr.maxX - wxSpan * 0.12, yBottom + wySpan * 0.05, 0.85);

  // Draw road + endpoints icons
  drawRoad(homeC, midC, uniC);
  drawHouse(homeC.x, homeC.y);
  drawCampus(uniC.x, uniC.y);

  // Car rotation
  const tanC0 = tr.toCanvas({ x: 0, y: 0 });
  const tanC1 = tr.toCanvas({ x: tan.x, y: tan.y });
  const dx = tanC1.x - tanC0.x;
  const dy = tanC1.y - tanC0.y;
  const ang = Math.atan2(dy, dx);

  drawCar(carC.x, carC.y, ang);
}

/* =========================
   Readout
   ========================= */

function updateReadout() {
  if (!readoutEl) return;

  const p = mergedParams(currentOverrides);
  const r = currentResult || normalizeResult(null, p);

  readoutEl.innerHTML = `
    <div>t = ${fmt3(simHours)} h</div>

    <div>v̄<sub>x</sub> = ${fmt3(r.vx)} km/h</div>
    <div>v̄<sub>y</sub> = ${fmt3(r.vy)} km/h</div>
    <div>|v̄| = ${fmt3(r.v_mag)} km/h</div>

    <div>avg speed (to uni) = ${fmt3(r.avg_speed)} km/h</div>

    <div>avg speed (round trip) = ${fmt3(r.avg_speed_round)} km/h</div>
    <div>v̄ (round trip) = 0.000 km/h</div>
  `;
}
