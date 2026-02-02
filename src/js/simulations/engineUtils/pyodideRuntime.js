// js/simulations/engineUtils/pyodideRuntime.js
// Shared Pyodide loader + problems module loader used by multiple engines.

const DEFAULT_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.25.1/full/";

let pyodidePromise = null;
let pyodideInstance = null;

const loadedModules = new Set();
let problemsPackageReady = false;

async function initPyodide(indexURL = DEFAULT_INDEX_URL) {
  if (pyodideInstance) return pyodideInstance;
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      // loadPyodide is global from the Pyodide script
      const py = await loadPyodide({ indexURL });
      pyodideInstance = py;
      return py;
    })();
  }
  return pyodidePromise;
}

function ensureProblemsPackage(pyodide) {
  if (problemsPackageReady) return;

  const FS = pyodide.FS;
  try {
    const info = FS.analyzePath("problems");
    if (!info.exists) {
      FS.mkdir("problems");
      FS.writeFile("problems/__init__.py", "");
    }
  } catch (_e) {
    try { FS.mkdir("problems"); } catch (_e2) {}
    try { FS.writeFile("problems/__init__.py", ""); } catch (_e3) {}
  }

  problemsPackageReady = true;
}

export async function getPyodide(opts = {}) {
  const pyodide = await initPyodide(opts.indexURL || DEFAULT_INDEX_URL);
  ensureProblemsPackage(pyodide);
  return pyodide;
}

export async function ensureProblemModule(moduleName, opts = {}) {
  if (!moduleName) throw new Error("ensureProblemModule: moduleName is required");

  const pyodide = await getPyodide(opts);

  if (loadedModules.has(moduleName)) return pyodide;

  const baseUrl = opts.baseUrl || "python/problems";
  const url = `${baseUrl}/${moduleName}.py`;

  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Could not load Python module ${moduleName} (${resp.status}) from ${url}`);
  }

  const code = await resp.text();
  pyodide.FS.writeFile(`problems/${moduleName}.py`, code);
  loadedModules.add(moduleName);

  return pyodide;
}

// Optional: useful during dev if you want to “reload” a module.
export function clearProblemModuleCache(moduleName = null) {
  if (!moduleName) {
    loadedModules.clear();
    return;
  }
  loadedModules.delete(moduleName);
}
