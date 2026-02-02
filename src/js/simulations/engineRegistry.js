import * as verticalEngine from "./engines/verticalEngine.js";
import * as avgVelocityEngine from "./engines/avgVelocityEngine.js";

// Map short engine ids to engine implementations.
// The config layer only deals with the string keys (e.g., "vertical").
const ENGINES = {
  vertical: {
    initSimulation: verticalEngine.initVerticalSimulation,
    loadProblem: verticalEngine.loadVerticalProblem,
    jumpToTime: verticalEngine.jumpToVerticalTime,
    isRunning: verticalEngine.isVerticalRunning,
    getState: verticalEngine.getVerticalState,
    getDynamicTimeMax: verticalEngine.getDynamicTimeMax,
    setAnimationSpeed: verticalEngine.setVerticalSpeedMultiplier,
    getAnimationSpeed: verticalEngine.getVerticalSpeedMultiplier,
  },

  "avg-velocity": {
    initSimulation: avgVelocityEngine.initSimulation,
    loadProblem: avgVelocityEngine.loadProblem,
    jumpToTime: avgVelocityEngine.jumpToTime,
    isRunning: avgVelocityEngine.isRunning,
    getState: avgVelocityEngine.getState,
    setAnimationSpeed: avgVelocityEngine.setAnimationSpeed,
    getAnimationSpeed: avgVelocityEngine.getAnimationSpeed,
  },

  // Template for adding a new engine later:
  //
  // "projectile-2d": {
  //   initSimulation: projectile2d.init,
  //   loadProblem: projectile2d.loadProblem,
  //   jumpToTime: projectile2d.jumpToTime,
  //   isRunning: projectile2d.isRunning,
  //   getState: projectile2d.getState,
  //   getDynamicTimeMax: projectile2d.getDynamicTimeMax,
  //   setAnimationSpeed: projectile2d.setAnimationSpeed,
  //   getAnimationSpeed: projectile2d.getAnimationSpeed,
  // }
};

// Return the engine object for a given type string.
export function getEngineForType(type) {
  return ENGINES[type] || null;
}

export function getAllEngineTypes() {
  return Object.keys(ENGINES);
}
