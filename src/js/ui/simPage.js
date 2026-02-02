import { SIM_CATEGORIES } from "../config/simCatalog.js";
import { buildParamControls } from "./../ui/paramControls.js";
import { getEngineForType } from "../simulations/engineRegistry.js";
import { formatNumber } from "../utils/format.js";

let initializedEngineTypes = new Set();

let currentCategory = null;
let currentProblemId = null;
let currentProblemParams = {};
let currentParamControls = null;
let currentEngineType = null;

// Vertical-only: "jump to time" syncing
let timeInputEl = null;
let timeSyncStarted = false;
let resetHooked = false;

// Per-engine speed selects
let verticalSpeedSelectEl = null;
let verticalSpeedHooked = false;

let avgVelocitySpeedSelectEl = null;
let avgVelocitySpeedHooked = false;

const COMING_SOON_MESSAGES = {
  problemScaffolded:
    "Coming soon: this problem is scaffolded but the animation has not been implemented yet.",
  noEngineForCategory:
    "Coming soon: this category has a module but no engine wired up yet.",
  noViewForEngine:
    "Coming soon: this category does not yet have a simulation view.",
  categoryUnimplemented:
    "Coming soon: this category does not yet have an implemented simulation.",
};

function hideAllSimUI() {
  document.getElementById("vertical-sim-container")?.classList.add("hidden");
  document.getElementById("avg-velocity-sim-container")?.classList.add("hidden");

  document.getElementById("vertical-readout")?.classList.add("hidden");
  document.getElementById("avg-velocity-readout")?.classList.add("hidden");
}

function showComingSoon(comingSoonBox, reasonKey) {
  if (!comingSoonBox) return;

  const msg =
    COMING_SOON_MESSAGES[reasonKey] ||
    "Coming soon: this simulation is not yet available.";

  comingSoonBox.textContent = msg;
  comingSoonBox.classList.remove("hidden");
}

// Sort problems by numeric part of id (e.g. 2.7-54 -> 54)
function sortProblemsByIdNumber(problems) {
  return (problems || [])
    .map((p) => {
      const match = /(\d+(\.\d+)?)\s*-\s*(\d+)/.exec(p.id);
      const number = match ? parseFloat(match[3]) : Number.MAX_VALUE;
      return { ...p, _sortKey: number };
    })
    .sort((a, b) => a._sortKey - b._sortKey);
}

/* =========================
   Vertical-only timeJump helpers
   ========================= */

function computeDynamicTimeMax(problem, params = {}) {
  if (!problem) return null;

  const timeParam = (problem.parameters || []).find((p) => p.role === "timeJump");
  if (!timeParam) return null;

  const engineType = problem.engine || currentCategory?.type;
  const engine = engineType ? getEngineForType(engineType) : null;

  if (engine?.getDynamicTimeMax) {
    const val = engine.getDynamicTimeMax(problem, params);
    if (Number.isFinite(val) && val > 0) return val;
  }

  if (Number.isFinite(timeParam.max)) {
    const padded = timeParam.max * 1.02;
    return Math.floor(padded * 1000) / 1000;
  }

  return null;
}

function applyTimeJumpConstraints(problem) {
  if (!currentParamControls || !problem) return;

  const timeParam = (problem.parameters || []).find((p) => p.role === "timeJump");
  if (!timeParam) return;

  const ctrl = currentParamControls.getControl(timeParam.name);
  if (!ctrl?.input) return;

  const input = ctrl.input;
  const params = currentProblemParams || {};

  const min = Number.isFinite(timeParam.min) ? Number(timeParam.min) : 0;
  const dynMax = computeDynamicTimeMax(problem, params);

  let max =
    Number.isFinite(dynMax) ? dynMax :
      Number.isFinite(timeParam.max) ? Number(timeParam.max) :
        null;

  input.min = String(min);
  if (Number.isFinite(max) && max > min) {
    input.max = String(max);
    timeParam.max = max;
  }

  if (!input.step || Number(input.step) > 0.001) {
    input.step = "0.001";
  }
}

/* =========================
   Param UI builder
   ========================= */

function buildProblemParamsUI(problem, engine, paramsContainer) {
  currentProblemParams = {};
  timeInputEl = null;

  currentParamControls?.destroy();
  currentParamControls = null;

  if (!paramsContainer) {
    (problem.parameters || []).forEach((p) => {
      currentProblemParams[p.name] = p.default;
    });
    return { ...currentProblemParams };
  }

  currentParamControls = buildParamControls(
    paramsContainer,
    problem.parameters || [],
    {},
    async (name, value, { isValid, param }) => {
      if (!isValid || !engine) return;

      currentProblemParams[name] = value;

      if (param.role === "timeJump") {
        timeInputEl = currentParamControls.getControl(name)?.input ?? timeInputEl;
        applyTimeJumpConstraints(problem);

        if (currentEngineType === "vertical" && !engine.isRunning()) {
          await engine.jumpToTime(value);
        }
        return;
      }

      if (problem.moduleName) {
        await engine.loadProblem(problem.moduleName, { ...currentProblemParams });
      }

      applyTimeJumpConstraints(problem);
    }
  );

  currentProblemParams = { ...currentParamControls.values };

  const timeParam = problem.parameters?.find((p) => p.role === "timeJump");
  if (timeParam) {
    timeInputEl =
      currentParamControls.getControl(timeParam.name)?.input ?? null;
    applyTimeJumpConstraints(problem);
  }

  return { ...currentProblemParams };
}

/* =========================
   Time sync loop (vertical only)
   ========================= */

function startTimeSyncLoop() {
  if (timeSyncStarted) return;
  timeSyncStarted = true;

  const loop = () => {
    if (timeInputEl && currentEngineType === "vertical") {
      const engine = getEngineForType("vertical");
      const state = engine?.getState?.();

      if (engine?.isRunning?.() && Number.isFinite(state?.t)) {
        timeInputEl.value = formatNumber(state.t, 3);
        timeInputEl.disabled = true;
        timeInputEl.classList.add("param-input--disabled");
      } else {
        timeInputEl.disabled = false;
        timeInputEl.classList.remove("param-input--disabled");
      }
    }
    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

/* =========================
   Problem switcher
   ========================= */

async function updateProblemView(category, problem, ui) {
  const { problemDescEl, comingSoonBox, problemListEl } = ui;

  hideAllSimUI();
  comingSoonBox?.classList.add("hidden");

  currentCategory = category;
  currentProblemId = problem.id;

  const engineType = problem.engine || category.type;
  currentEngineType = engineType;

  const engine = engineType ? getEngineForType(engineType) : null;

  problemDescEl && (problemDescEl.textContent = problem.description || "");

  problemListEl?.querySelectorAll(".problem-card").forEach((card) => {
    card.classList.toggle(
      "problem-card--active",
      card.dataset.problemId === problem.id
    );
  });

  if (!problem.moduleName) {
    showComingSoon(comingSoonBox, "problemScaffolded");
    return;
  }

  if (!engine) {
    showComingSoon(comingSoonBox, "noEngineForCategory");
    return;
  }

  // ---------- VERTICAL ----------
  if (engineType === "vertical") {
    const params = buildProblemParamsUI(
      problem,
      engine,
      document.getElementById("vertical-params")
    );

    document.getElementById("vertical-sim-container")?.classList.remove("hidden");
    document.getElementById("vertical-readout")?.classList.remove("hidden");

    await engine.loadProblem(problem.moduleName, params);
    return;
  }

  // ---------- AVG VELOCITY ----------
  if (engineType === "avg-velocity") {
    if (!initializedEngineTypes.has("avg-velocity")) {
      engine.initSimulation({
        canvasId: "avg-velocity-canvas",
        readoutId: "avg-velocity-readout",
        startBtnId: "avg-velocity-start-btn",
        pauseBtnId: "avg-velocity-pause-btn",
        resetBtnId: "avg-velocity-reset-btn",
      });
      initializedEngineTypes.add("avg-velocity");
    }

    const params = buildProblemParamsUI(
      problem,
      engine,
      document.getElementById("avg-velocity-params")
    );

    document
      .getElementById("avg-velocity-sim-container")
      ?.classList.remove("hidden");
    document.getElementById("avg-velocity-readout")?.classList.remove("hidden");

    await engine.loadProblem(problem.moduleName, params);
    return;
  }

  showComingSoon(comingSoonBox, "noViewForEngine");
}

/* =========================
   Page setup
   ========================= */

function setupSimulationsPage() {
  const categoryListEl = document.getElementById("sim-category-list");
  const categoryViewEl = document.getElementById("sim-category-view");
  const backBtn = document.getElementById("btn-back-to-categories");

  const categoryTitleEl = document.getElementById("sim-category-title");
  const categoryDescEl = document.getElementById("sim-category-description");

  const problemListEl = document.getElementById("sim-problem-list");
  const problemDescEl = document.getElementById("sim-problem-description");
  const comingSoonBox = document.getElementById("coming-soon-message");

  // Per-engine speed selects from HTML
  verticalSpeedSelectEl = document.getElementById("vertical-speed-select");
  avgVelocitySpeedSelectEl = document.getElementById("avg-velocity-speed-select");

  if (categoryListEl && categoryListEl.children.length === 0) {
    SIM_CATEGORIES.forEach((cat) => {
      const card = document.createElement("button");
      card.className = "category-card";
      card.textContent = cat.title;
      card.type = "button";

      card.addEventListener("click", async () => {
        currentCategory = cat;

        hideAllSimUI();
        comingSoonBox?.classList.add("hidden");

        categoryListEl.classList.add("hidden");
        categoryViewEl.classList.remove("hidden");
        backBtn?.classList.remove("hidden");

        categoryTitleEl && (categoryTitleEl.textContent = cat.title);
        categoryDescEl && (categoryDescEl.textContent = cat.description || "");

        const problems = sortProblemsByIdNumber(cat.problems || []);
        const implemented = problems.filter((p) => !!p.moduleName);

        problemListEl.innerHTML = "";
        problems.forEach((p) => {
          const btn = document.createElement("button");
          btn.textContent = p.id;
          btn.className = "problem-card";

          if (!p.moduleName) {
            btn.classList.add("problem-card--disabled");
          } else {
            btn.addEventListener("click", async () => {
              await updateProblemView(cat, p, {
                problemDescEl,
                comingSoonBox,
                problemListEl,
              });
            });
          }

          problemListEl.appendChild(btn);
        });

        // Init engines once (and hook their speed controls once)
        const engine = getEngineForType(cat.type);

        if (engine && cat.type === "vertical" && !initializedEngineTypes.has("vertical")) {
          engine.initSimulation({
            canvasId: "vertical-sim-canvas",
            startBtnId: "vertical-start-btn",
            pauseBtnId: "vertical-pause-btn",
            resetBtnId: "vertical-reset-btn",
            readoutId: "vertical-readout",
          });

          initializedEngineTypes.add("vertical");

          if (verticalSpeedSelectEl && !verticalSpeedHooked) {
            verticalSpeedHooked = true;
            verticalSpeedSelectEl.addEventListener("change", () => {
              const val = parseFloat(verticalSpeedSelectEl.value);
              const eng = getEngineForType("vertical");
              eng?.setAnimationSpeed?.(val);
            });
          }
        }

        if (engine && cat.type === "avg-velocity" && !initializedEngineTypes.has("avg-velocity")) {
          engine.initSimulation({
            canvasId: "avg-velocity-canvas",
            readoutId: "avg-velocity-readout",
            startBtnId: "avg-velocity-start-btn",
            pauseBtnId: "avg-velocity-pause-btn",
            resetBtnId: "avg-velocity-reset-btn",
          });

          initializedEngineTypes.add("avg-velocity");

          if (avgVelocitySpeedSelectEl && !avgVelocitySpeedHooked) {
            avgVelocitySpeedHooked = true;
            avgVelocitySpeedSelectEl.addEventListener("change", () => {
              const val = parseFloat(avgVelocitySpeedSelectEl.value);
              const eng = getEngineForType("avg-velocity");
              eng?.setAnimationSpeed?.(val);
            });
          }
        }

        if (implemented.length > 0) {
          await updateProblemView(cat, implemented[0], {
            problemDescEl,
            comingSoonBox,
            problemListEl,
          });
        } else {
          showComingSoon(comingSoonBox, "categoryUnimplemented");
        }

        // Vertical reset hook (timeJump reset only)
        const resetBtn = document.getElementById("vertical-reset-btn");
        if (resetBtn && !resetHooked) {
          resetHooked = true;
          resetBtn.addEventListener("click", () => {
            if (!currentCategory || !currentProblemId) return;
            if (currentEngineType !== "vertical") return;

            const prob = (currentCategory.problems || []).find(
              (p) => p.id === currentProblemId
            );
            if (!prob || !prob.parameters) return;

            const tParam = prob.parameters.find((p) => p.role === "timeJump");
            if (!tParam) return;

            const def = tParam.default ?? 0;

            if (timeInputEl) {
              timeInputEl.value = formatNumber(def, 3);

              const field = timeInputEl.closest(".param-field");
              if (field) {
                const err = field.querySelector(".param-error");
                if (err) err.textContent = "";
              }
            }

            currentProblemParams[tParam.name] = def;
            applyTimeJumpConstraints(prob);
          });
        }

        startTimeSyncLoop();
      });

      categoryListEl.appendChild(card);
    });
  }

  backBtn?.addEventListener("click", () => {
    hideAllSimUI();
    currentParamControls?.destroy();
    currentParamControls = null;

    categoryViewEl.classList.add("hidden");
    categoryListEl.classList.remove("hidden");
    backBtn.classList.add("hidden");
  });
}

export { setupSimulationsPage };
