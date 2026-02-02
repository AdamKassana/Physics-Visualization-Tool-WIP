// js/simulations/engineUtils/pythonInvoke.js
// Shared Python invocation helpers

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function pythonLiteralDict(obj) {
  const entries = Object.entries(obj || {})
    .map(([k, v]) => [k, num(v)])
    .filter(([, v]) => v !== null);

  const parts = entries.map(([k, v]) => `${JSON.stringify(k)}: ${v}`);
  return `{${parts.join(", ")}}`;
}

export function pyToJsSafe(value) {
  if (value == null) return null;

  let out = value;

  try {
    if (out && typeof out.toJs === "function") {
      out = out.toJs();
    }
  } catch (_e) {
    // ignore; fall through
  }

  // Convert list-of-pairs [[k,v],...] to object
  if (Array.isArray(out) && out.length > 0 && Array.isArray(out[0]) && out[0].length === 2) {
    try {
      out = Object.fromEntries(out);
    } catch (_e) {}
  }

  // Convert Map to object
  if (out instanceof Map) {
    try {
      out = Object.fromEntries(out.entries());
    } catch (_e) {}
  }

  // Best-effort destroy original proxy (if still proxy)
  try {
    if (value && typeof value.destroy === "function") value.destroy();
  } catch (_e) {}

  return out;
}

export async function importOrReloadProblemModule(pyodide, moduleName) {
  if (!pyodide) throw new Error("importOrReloadProblemModule: pyodide is required");
  if (!moduleName) throw new Error("importOrReloadProblemModule: moduleName is required");

  const pyCode = `
import importlib, sys
mod_name = "problems.${moduleName}"
if mod_name in sys.modules:
    mod = importlib.reload(sys.modules[mod_name])
else:
    mod = importlib.import_module(mod_name)
mod
`;
  const proxy = await pyodide.runPythonAsync(pyCode);
  // Returning a module proxy isn’t useful in JS; just destroy it
  try {
    if (proxy && typeof proxy.destroy === "function") proxy.destroy();
  } catch (_e) {}
}

export async function callSolve(pyodide, moduleName, params = {}, opts = {}) {
  if (!pyodide) throw new Error("callSolve: pyodide is required");
  if (!moduleName) throw new Error("callSolve: moduleName is required");

  const fnName = opts.fnName || "solve";
  const dictLiteral = pythonLiteralDict(params);

  const pyCode = `
import importlib, sys, builtins, inspect

mod_name = "problems.${moduleName}"
if mod_name in sys.modules:
    mod = importlib.reload(sys.modules[mod_name])
else:
    mod = importlib.import_module(mod_name)

P = ${dictLiteral}

fn = getattr(mod, "${fnName}")

# Call solve() robustly across common signatures:
# 1) solve(P) where P is a dict
# 2) solve(**P) where keys are named args
# 3) solve() where module reads a global PARAMS / builtins.PARAMS
res = None
last_err = None

try:
    sig = inspect.signature(fn)
    param_count = len(sig.parameters)
    if param_count == 0:
        builtins.PARAMS = P
        try:
            setattr(mod, "PARAMS", P)
        except Exception:
            pass
        res = fn()
    elif param_count == 1:
        res = fn(P)
    else:
        try:
            res = fn(**P)
        except Exception:
            res = fn(P)
except Exception as e:
    last_err = e
    # fallback attempts
    try:
        res = fn(P)
    except Exception:
        try:
            res = fn(**P)
        except Exception:
            builtins.PARAMS = P
            try:
                setattr(mod, "PARAMS", P)
            except Exception:
                pass
            res = fn()

res
`;

  const proxy = await pyodide.runPythonAsync(pyCode);
  return pyToJsSafe(proxy);
}

// Sets up a "stepper" module contract:
// module must export initial_state() and step(state, dt)
export async function loadStepper(pyodide, moduleName, overrides = {}, opts = {}) {
  if (!pyodide) throw new Error("loadStepper: pyodide is required");
  if (!moduleName) throw new Error("loadStepper: moduleName is required");

  const builtinsPrefix = opts.builtinsPrefix || "tk";
  const stateVar = opts.stateVar || "state";

  const dictLiteral = pythonLiteralDict(overrides);

  const pyCode = `
import importlib, sys, builtins

mod_name = "problems.${moduleName}"
if mod_name in sys.modules:
    current = importlib.reload(sys.modules[mod_name])
else:
    current = importlib.import_module(mod_name)

# overrides available to python problems
builtins.${builtinsPrefix}_param_overrides = ${dictLiteral}

# wire function handles
builtins.${builtinsPrefix}_initial_state = getattr(current, "initial_state")
builtins.${builtinsPrefix}_step = getattr(current, "step")

# initialize shared python-side state
${stateVar} = builtins.${builtinsPrefix}_initial_state()
${stateVar}
`;

  const proxy = await pyodide.runPythonAsync(pyCode);
  return proxy; // caller can convert it using their own normalization
}

export async function stepStepper(pyodide, dtSeconds, opts = {}) {
  if (!pyodide) throw new Error("stepStepper: pyodide is required");

  const builtinsPrefix = opts.builtinsPrefix || "tk";
  const stateVar = opts.stateVar || "state";

  const dt = num(dtSeconds);
  if (dt == null || dt < 0) throw new Error("stepStepper: dtSeconds must be a finite number >= 0");

  const pyCode = `
dt = float(${dt})
${stateVar} = ${builtinsPrefix}_step(${stateVar}, dt)
${stateVar}
`;

  const proxy = await pyodide.runPythonAsync(pyCode);
  return proxy;
}
