// Engine for 1D vertical motion problems using Pyodide-backed Python modules.

import { formatNumber } from "../../utils/format.js";
import { getPyodide, ensureProblemModule } from "../engineUtils/pyodideRuntime.js";
import { createRafLoop } from "../engineUtils/rafLoop.js";
import { resolveDomTargets } from "../engineUtils/domUtils.js";
import { loadStepper } from "../engineUtils/pythonInvoke.js";

let currentModuleName = null;
let currentState = null;
let currentOverrides = {};
let problemGeneration = 0;
let currentMaxVisibleHeight = 60;

// Animation speed multiplier (1× by default)
let speedMultiplier = 1.0;

let canvas = null;
let ctx = null;
let readoutEl = null;

let controlsHooked = false;

// Scene / object config per problem module
const PROBLEM_SCENES = {
  problem_2_7_42: { scene: "bridge", object: "rock" },
  problem_2_7_47: { scene: "cliff", object: "rock" },
  problem_2_7_54: { scene: "window", object: "ball", highlightWindow: true },
  problem_2_7_57: { scene: "balloon", object: "coin" },
};

/* =========================
   Shared RAF loop
   ========================= */

const raf = createRafLoop({
  onFrame: async ({ dtSeconds }) => {
    await stepOneFrame(dtSeconds);
  },
});

/* =========================
   DOM
   ========================= */

function hookControlsOnce(startBtnEl, pauseBtnEl, resetBtnEl) {
  if (controlsHooked) return;
  controlsHooked = true;

  startBtnEl?.addEventListener("click", () => {
    if (!currentModuleName) {
      console.warn("[TrentKinetix] Start pressed but no problem module is active yet.");
      return;
    }
    console.log("[TrentKinetix] Starting simulation");
    raf.resetTimestamp();
    raf.start();
  });

  pauseBtnEl?.addEventListener("click", () => {
    console.log("[TrentKinetix] Pausing simulation");
    raf.stop();
  });

  resetBtnEl?.addEventListener("click", async () => {
    console.log("[TrentKinetix] Resetting simulation");
    raf.stop();

    if (currentModuleName) {
      problemGeneration += 1;
      await setCurrentProblemModule(currentModuleName);
    } else {
      currentState = { t: 0, y: 0, vy: 0 };
      drawCurrentState();
    }
  });
}

/* =========================
   Python ↔ JS state normalization
   ========================= */

function pyProxyToState(obj) {
  if (!obj) {
    return { t: 0, y: 0, vy: 0 };
  }

  let t = 0;
  let y = 0;
  let vy = 0;

  // Plain JS object
  if (
    typeof obj === "object" &&
    obj !== null &&
    !Array.isArray(obj) &&
    ("t" in obj || "y" in obj || "vy" in obj)
  ) {
    t = Number(obj.t ?? obj.time ?? 0);
    y = Number(obj.y ?? obj.position ?? 0);
    vy = Number(obj.vy ?? obj.v ?? obj.velocity ?? 0);
  }
  // Dict-like PyProxy with .get()
  else if (typeof obj.get === "function") {
    t = Number(obj.get("t") ?? obj.get("time") ?? 0);
    y = Number(obj.get("y") ?? obj.get("position") ?? 0);
    vy = Number(obj.get("vy") ?? obj.get("v") ?? obj.get("velocity") ?? 0);
  }

  if (!Number.isFinite(t)) t = 0;
  if (!Number.isFinite(y)) y = 0;
  if (!Number.isFinite(vy)) vy = 0;

  try {
    if (typeof obj.destroy === "function") obj.destroy();
  } catch (_e) { }

  return { t, y, vy };
}

/* =========================
   Problem loading
   ========================= */

async function setCurrentProblemModule(moduleName) {
  // Ensure python module exists/loaded in shared runtime
  const pyodide = await ensureProblemModule(moduleName);

  // Shared helper: imports/reloads module, sets builtins overrides + tk_initial_state/tk_step,
  // and initializes python-side `state`
  const stateProxy = await loadStepper(pyodide, moduleName, currentOverrides, {
    builtinsPrefix: "tk",
    stateVar: "state",
  });

  currentModuleName = moduleName;
  currentState = pyProxyToState(stateProxy);

  // Pause after load (matches prior behavior)
  raf.stop();

  console.log("[TrentKinetix] Switched to problem module:", moduleName);
  drawCurrentState();
}

// Adjust vertical range so motion uses most of the canvas.
function updateViewRangeFromOverrides() {
  const g = 9.81;
  const MIN_VISIBLE = 15;

  const y0 = Number((currentOverrides && currentOverrides.y0) ?? 0);
  const v0 = Number((currentOverrides && currentOverrides.v0) ?? 0);

  let maxHeight = y0;

  if (Number.isFinite(v0) && v0 > 0) {
    maxHeight = Math.max(maxHeight, y0 + (v0 * v0) / (2 * g));
  }

  if (!Number.isFinite(maxHeight) || maxHeight <= 0) {
    maxHeight = MIN_VISIBLE;
  }

  maxHeight *= 1.05;
  currentMaxVisibleHeight = Math.max(MIN_VISIBLE, maxHeight);
}

/* =========================
   Scene helpers
   ========================= */

function drawBridgeExtras(ctx, canvas, groundY, heightToPixel, bridgeHeight) {
  const w = canvas.width;
  const h = canvas.height;

  // Water
  ctx.fillStyle = "#4d94db";
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.strokeStyle = "#336699";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  // Deck
  const deckY = heightToPixel(bridgeHeight);
  const deckThickness = 10;
  ctx.fillStyle = "#cccccc";
  ctx.fillRect(0, deckY - deckThickness / 2, w, deckThickness);

  // Supports
  ctx.fillStyle = "#999999";
  const numSupports = 5;
  for (let i = 0; i < numSupports; i++) {
    const x = (w / (numSupports + 1)) * (i + 1);
    ctx.fillRect(
      x - 4,
      deckY + deckThickness / 2,
      8,
      groundY - (deckY + deckThickness / 2)
    );
  }
}

function drawCliffExtras(ctx, canvas, groundY, heightToPixel, cliffHeight, centerX) {
  const topY = heightToPixel(cliffHeight);

  const baseLeft = centerX - 30;
  const baseRight = centerX + 22;

  ctx.fillStyle = "#b08a5a";
  ctx.beginPath();
  ctx.moveTo(baseLeft, groundY);
  ctx.lineTo(baseLeft, topY);
  ctx.lineTo(centerX, topY - 8);
  ctx.lineTo(baseRight, topY + 6);
  ctx.lineTo(baseRight - 6, groundY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#8a6231";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX - 15, groundY - 12);
  ctx.lineTo(centerX - 10, groundY - 28);
  ctx.lineTo(centerX - 12, groundY - 44);
  ctx.stroke();
}

// Window building; returns window bounds in meters.
function drawWindowExtras(ctx, canvas, groundY, heightToPixel, centerX) {
  const windowBottomH = 7.5;
  const windowHeightH = 2.0;
  const buildingTopH = 15.0;

  const buildingWidth = canvas.width * 0.25;
  const buildingX = centerX - buildingWidth / 2;

  const buildingTopY = heightToPixel(buildingTopH);

  ctx.fillStyle = "#dddddd";
  ctx.fillRect(buildingX, buildingTopY, buildingWidth, groundY - buildingTopY);

  const windowBottomY = heightToPixel(windowBottomH);
  const windowTopY = heightToPixel(windowBottomH + windowHeightH);
  const windowHeightPx = windowBottomY - windowTopY;
  const inset = 20;

  ctx.fillStyle = "#a6c8ff";
  ctx.fillRect(buildingX + inset, windowTopY, buildingWidth - 2 * inset, windowHeightPx);

  ctx.strokeStyle = "#666666";
  ctx.lineWidth = 2;
  ctx.strokeRect(buildingX + inset, windowTopY, buildingWidth - 2 * inset, windowHeightPx);

  return { windowBottomH, windowTopH: windowBottomH + windowHeightH };
}

function createRadialGradient(ctx, x, y, radius, offsetFactor, innerColor, outerColor) {
  const grad = ctx.createRadialGradient(
    x - radius * offsetFactor,
    y - radius * offsetFactor,
    radius * 0.2,
    x,
    y,
    radius
  );
  grad.addColorStop(0, innerColor);
  grad.addColorStop(1, outerColor);
  return grad;
}

function drawProjectileObject(ctx, x, yPixel, radius, { objectType, isInsideWindow }) {
  ctx.beginPath();
  ctx.arc(x, yPixel, radius, 0, 2 * Math.PI);

  if (objectType === "coin") {
    ctx.fillStyle = createRadialGradient(ctx, x, yPixel, radius, 0.4, "#fff9c4", "#fdd835");
    ctx.fill();
    ctx.strokeStyle = "#b59400";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (objectType === "rock") {
    ctx.fillStyle = createRadialGradient(ctx, x, yPixel, radius, 0.4, "#f5f5f5", "#616161");
    ctx.fill();
    ctx.strokeStyle = "#424242";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    if (isInsideWindow) {
      ctx.fillStyle = "#00ff00";
      ctx.fill();
      ctx.strokeStyle = "#006600";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = createRadialGradient(ctx, x, yPixel, radius, 0.3, "#ffebee", "#c62828");
      ctx.fill();
      ctx.strokeStyle = "#8b0000";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

/* =========================
   Rendering
   ========================= */

function drawCurrentState() {
  if (!canvas || !ctx || !currentState) return;

  const { y } = currentState;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const labelTopMargin = 18;
  const groundY = canvas.height - 40;
  const usableHeight = groundY - labelTopMargin;
  const centerX = canvas.width * 0.5;

  const sceneConfig = PROBLEM_SCENES[currentModuleName] || {};
  const scene = sceneConfig.scene || null;
  const objectType = sceneConfig.object || "ball";
  const highlightWindow = !!sceneConfig.highlightWindow;

  const isBridgeScene = scene === "bridge";
  const isCliffScene = scene === "cliff";
  const isWindowScene = scene === "window";
  const isBalloonScene = scene === "balloon";

  // Sky
  ctx.save();
  if (isBalloonScene) {
    const skyGradient = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGradient.addColorStop(0, "#cfe9ff");
    skyGradient.addColorStop(1, "#f5fbff");
    ctx.fillStyle = skyGradient;
  } else {
    ctx.fillStyle = "#e6f4ff";
  }
  ctx.fillRect(0, 0, canvas.width, groundY);
  ctx.restore();

  // Ground
  ctx.fillStyle = "#d9f2d9";
  ctx.fillRect(0, groundY, canvas.width, canvas.height - groundY);

  ctx.strokeStyle = "#555";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(canvas.width, groundY);
  ctx.stroke();

  const maxVisibleHeight = currentMaxVisibleHeight;
  const heightToPixel = (h) => {
    const clamped = Math.max(0, Math.min(maxVisibleHeight, h));
    return groundY - (clamped / maxVisibleHeight) * usableHeight;
  };

  let windowInfo = null;

  if (isBridgeScene) {
    const bridgeHeight = Number((currentOverrides && currentOverrides.y0) ?? 70.0);
    drawBridgeExtras(ctx, canvas, groundY, heightToPixel, bridgeHeight);
  } else if (isCliffScene) {
    const cliffHeight = Number((currentOverrides && currentOverrides.y0) ?? 8.3);
    drawCliffExtras(ctx, canvas, groundY, heightToPixel, cliffHeight, centerX);
  } else if (isWindowScene) {
    windowInfo = drawWindowExtras(ctx, canvas, groundY, heightToPixel, centerX);
  }

  // Grid
  ctx.save();
  const gridStep =
    maxVisibleHeight <= 50 ? 5 :
      maxVisibleHeight <= 200 ? 10 :
        maxVisibleHeight <= 600 ? 50 :
          100;

  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
  ctx.fillStyle = "#555";
  ctx.font = "12px sans-serif";

  for (let h = gridStep; h <= maxVisibleHeight + 1e-6; h += gridStep) {
    const yPix = heightToPixel(h);
    ctx.beginPath();
    ctx.moveTo(0, yPix);
    ctx.lineTo(canvas.width, yPix);
    ctx.stroke();
    ctx.fillText(`${Math.round(h)} m`, 6, yPix - 2);
  }

  ctx.setLineDash([]);
  ctx.restore();

  // Balloon background (kept as-is)
  if (isBalloonScene) {
    const y0 = Number((currentOverrides && currentOverrides.y0) ?? 300);

    const balloonOffsetPx = 20;
    const nominalBalloonY = heightToPixel(y0);
    const balloonY = nominalBalloonY - balloonOffsetPx;

    const balloonX = centerX;
    const balloonRadiusX = 18;
    const balloonRadiusY = 24;

    ctx.save();

    const w = canvas.width;
    const h = canvas.height;

    // Mountains
    ctx.fillStyle = "#9ab3d2";
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w * 0.25, h * 0.55);
    ctx.lineTo(w * 0.5, groundY);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.5, groundY);
    ctx.lineTo(w * 0.75, h * 0.5);
    ctx.lineTo(w, groundY);
    ctx.closePath();
    ctx.fill();

    // Balloon envelope
    ctx.fillStyle = "#e0e0e0";
    ctx.beginPath();
    ctx.ellipse(balloonX, balloonY, balloonRadiusX, balloonRadiusY, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = "#9e9e9e";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Basket
    const basketWidth = 16;
    const basketHeight = 10;
    const basketY = balloonY + balloonRadiusY + 6;
    ctx.fillStyle = "#a1887f";
    ctx.fillRect(balloonX - basketWidth / 2, basketY, basketWidth, basketHeight);
    ctx.strokeStyle = "#6d4c41";
    ctx.strokeRect(balloonX - basketWidth / 2, basketY, basketWidth, basketHeight);

    // Ropes
    ctx.beginPath();
    ctx.moveTo(balloonX - balloonRadiusX * 0.4, balloonY + balloonRadiusY * 0.7);
    ctx.lineTo(balloonX - basketWidth / 3, basketY);
    ctx.moveTo(balloonX + balloonRadiusX * 0.4, balloonY + balloonRadiusY * 0.7);
    ctx.lineTo(balloonX + basketWidth / 3, basketY);
    ctx.stroke();

    // Clouds
    const drawCloud = (cx, cy, r) => {
      ctx.beginPath();
      ctx.arc(cx - r, cy, r * 0.9, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(cx, cy - r * 0.5, r, Math.PI, 0);
      ctx.arc(cx + r, cy, r * 0.9, Math.PI * 1.5, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
    };

    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    drawCloud(canvas.width * 0.65, 40, 16);
    drawCloud(canvas.width * 0.8, 90, 20);
    drawCloud(canvas.width * 0.5, 130, 14);

    ctx.restore();
  }

  // Object
  const pixelY = heightToPixel(y);
  const x = centerX;
  const radius = 10;

  let isInsideWindow = false;
  if (isWindowScene && highlightWindow && windowInfo) {
    const yMid = y;
    if (yMid >= windowInfo.windowBottomH && yMid <= windowInfo.windowTopH) {
      isInsideWindow = true;
    }
  }

  drawProjectileObject(ctx, x, pixelY, radius, { objectType, isInsideWindow });

  // Readout
  if (readoutEl) {
    const t = currentState.t ?? 0;
    const vy = currentState.vy ?? 0;

    readoutEl.innerHTML = `
      <div>t = ${formatNumber(t, 3)} s</div>
      <div>y = ${formatNumber(y, 3)} m</div>
      <div>v<sub>y</sub> = ${formatNumber(vy, 3)} m/s</div>
    `;
  }
}

/* =========================
   RAF step (engine-owned time model)
   ========================= */

async function stepOneFrame(dtSeconds) {
  if (!raf.isRunning() || !currentModuleName) return;

  const thisGeneration = problemGeneration;
  const pyodide = await getPyodide();

  if (!raf.isRunning() || thisGeneration !== problemGeneration) return;

  const dtEffective = dtSeconds * speedMultiplier;

  // Keep stepping minimal + stable; builtins holds tk_step; state is global
  const pyCode = `
import builtins
dt = float(${Number(dtEffective)})
state = builtins.tk_step(state, dt)
state
`;

  try {
    const newStateProxy = await pyodide.runPythonAsync(pyCode);
    if (!raf.isRunning() || thisGeneration !== problemGeneration) return;
    currentState = pyProxyToState(newStateProxy);
    drawCurrentState();
  } catch (err) {
    console.error("[TrentKinetix] Error stepping simulation:", err);
    raf.stop();
  }
}

/* =========================
   Dynamic max time helper (engine-side)
   ========================= */

export function getDynamicTimeMax(problem, params = {}) {
  if (!problem) return null;

  const timeParam = (problem.parameters || []).find((p) => p.role === "timeJump");
  if (!timeParam) return null;

  if (typeof problem.maxTime === "number" && Number.isFinite(problem.maxTime) && problem.maxTime > 0) {
    return Math.floor(problem.maxTime * 1000) / 1000;
  }

  const y0 = Number(params.y0 ?? params.y_initial ?? 0);
  const v0 = Number(params.v0 ?? params.v_initial ?? 0);
  let g = Number(params.g ?? params.gy);
  if (!Number.isFinite(g) || g === 0) g = 9.81;
  g = Math.abs(g);

  const a = -0.5 * g;
  const b = v0;
  const c = y0;

  const disc = b * b - 4 * a * c;
  let tGround = null;

  if (disc >= 0) {
    const sqrtD = Math.sqrt(disc);
    const t1 = (-b + sqrtD) / (2 * a);
    const t2 = (-b - sqrtD) / (2 * a);
    const pos = [t1, t2].filter((t) => t > 0 && Number.isFinite(t));
    if (pos.length > 0) tGround = Math.max(...pos);
  }

  if (Number.isFinite(tGround) && tGround > 0) {
    return Math.floor(tGround * 1000) / 1000;
  }

  if (typeof timeParam.max === "number" && Number.isFinite(timeParam.max)) {
    return Math.floor(timeParam.max * 1000) / 1000;
  }

  return null;
}

/* =========================
   Public API (used by engineRegistry)
   ========================= */

export function initVerticalSimulation({ canvasId, startBtnId, pauseBtnId, resetBtnId, readoutId }) {
  const dom = resolveDomTargets(
    { canvasId, startBtnId, pauseBtnId, resetBtnId, readoutId },
    {}
  );

  canvas = dom.canvasEl;
  ctx = canvas?.getContext("2d") || null;
  readoutEl = dom.readoutEl;

  hookControlsOnce(dom.startBtnEl, dom.pauseBtnEl, dom.resetBtnEl);

  currentState = { t: 0, y: 0, vy: 0 };
  drawCurrentState();
}

export async function loadVerticalProblem(moduleName, overrides = {}) {
  raf.stop();
  problemGeneration += 1;

  currentOverrides = overrides || {};
  currentModuleName = moduleName;

  updateViewRangeFromOverrides();
  await setCurrentProblemModule(moduleName);
}

export async function jumpToVerticalTime(tTarget) {
  if (!currentModuleName) return;

  const pyodide = await ensureProblemModule(currentModuleName);

  const tVal = Number(tTarget);
  if (!Number.isFinite(tVal) || tVal < 0) return;

  raf.stop();

  const pyCode = `
t_target = float(${tVal})
state = tk_initial_state()
if t_target > 0:
    dt = t_target
    state = tk_step(state, dt)
state
`;

  try {
    const stateProxy = await pyodide.runPythonAsync(pyCode);
    currentState = pyProxyToState(stateProxy);
    drawCurrentState();
  } catch (err) {
    console.error("[TrentKinetix] Error jumping to time:", err);
  }
}

export function isVerticalRunning() {
  return raf.isRunning();
}

export function getVerticalState() {
  return currentState ? { ...currentState } : null;
}

// Engine-level speed API
export function setVerticalSpeedMultiplier(multiplier) {
  const m = Number(multiplier);
  if (!Number.isFinite(m) || m <= 0) {
    speedMultiplier = 1.0;
  } else {
    speedMultiplier = Math.min(4, Math.max(0.1, m));
  }
}

export function getVerticalSpeedMultiplier() {
  return speedMultiplier;
}
