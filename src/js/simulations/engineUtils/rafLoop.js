// js/simulations/engineUtils/rafLoop.js
// Lightweight RAF scheduler with start/pause + dt calculation.

export function createRafLoop({ onFrame, onStart, onStop } = {}) {
  if (typeof onFrame !== "function") {
    throw new Error("createRafLoop: onFrame must be a function");
  }

  let running = false;
  let lastTs = null;
  let rafId = null;
  let frameInFlight = false;

  async function tick(ts) {
    if (!running) return;

    // Prevent overlap if onFrame is async and takes longer than a frame
    if (frameInFlight) {
      rafId = requestAnimationFrame(tick);
      return;
    }

    if (lastTs == null) lastTs = ts;
    const dtSeconds = Math.max(0, (ts - lastTs) / 1000);
    lastTs = ts;

    frameInFlight = true;
    try {
      await onFrame({ ts, dtSeconds });
    } catch (err) {
      console.error("[rafLoop] onFrame error:", err);
      // Stop on error to avoid runaway failures
      running = false;
      lastTs = null;
      frameInFlight = false;
      if (typeof onStop === "function") onStop();
      return;
    }
    frameInFlight = false;

    if (running) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function start() {
    if (running) return;
    running = true;
    lastTs = null;
    if (typeof onStart === "function") onStart();
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (!running) return;
    running = false;
    lastTs = null;
    frameInFlight = false;
    if (rafId != null) cancelAnimationFrame(rafId);
    rafId = null;
    if (typeof onStop === "function") onStop();
  }

  function isRunning() {
    return running;
  }

  function resetTimestamp() {
    lastTs = null;
  }

  return { start, stop, isRunning, resetTimestamp };
}
