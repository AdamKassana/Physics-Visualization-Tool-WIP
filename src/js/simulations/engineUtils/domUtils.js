// js/simulations/engineUtils/domUtils.js
// Shared DOM target resolver for engines.
// Supports passing either element refs or element IDs.
// Falls back to provided defaults.

function getEl(v) {
  if (!v) return null;
  if (v instanceof HTMLElement) return v;
  if (typeof v === "string") return document.getElementById(v);
  return null;
}

export function resolveDomTargets(opts = {}, defaults = {}) {
  const out = {};

  // Allow opts to be omitted or passed as an element (rare but safe)
  const o = opts && typeof opts === "object" ? opts : {};
  const d = defaults && typeof defaults === "object" ? defaults : {};

  // canvas / readout
  out.canvasEl = getEl(o.canvasEl) || getEl(o.canvasId) || getEl(d.canvasEl) || getEl(d.canvasId);
  out.readoutEl = getEl(o.readoutEl) || getEl(o.readoutId) || getEl(d.readoutEl) || getEl(d.readoutId);

  // buttons
  out.startBtnEl = getEl(o.startBtnEl) || getEl(o.startBtnId) || getEl(d.startBtnEl) || getEl(d.startBtnId);
  out.pauseBtnEl = getEl(o.pauseBtnEl) || getEl(o.pauseBtnId) || getEl(d.pauseBtnEl) || getEl(d.pauseBtnId);
  out.resetBtnEl = getEl(o.resetBtnEl) || getEl(o.resetBtnId) || getEl(d.resetBtnEl) || getEl(d.resetBtnId);

  return out;
}
