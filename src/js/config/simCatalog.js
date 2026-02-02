import { getAllEngineTypes } from "../simulations/engineRegistry.js";

const ANIM_NOT_IMPLEMENTED_SUFFIX = " (Animation not implemented yet.)";

// Common "jump to time" parameter for vertical-motion problems.
function makeTimeJumpParam(max) {
  return {
    name: "t_target",
    label: "Jump to time t (s)",
    inputType: "number",
    role: "timeJump",
    min: 0,
    max,
    step: 0.1,
    default: 0,
  };
}

// v₀ parameter helper (vertical).
function makeV0Param(overrides = {}) {
  return {
    name: "v0",
    label: overrides.label ?? "Initial speed v₀ (m/s)",
    inputType: "number",
    min: overrides.min ?? 0,
    max: overrides.max ?? 40,
    step: overrides.step ?? 0.5,
    default: overrides.default ?? 10,
  };
}

// y₀ parameter helper (vertical).
function makeY0Param(overrides = {}) {
  return {
    name: "y0",
    label: overrides.label ?? "Initial height y₀ (m)",
    inputType: "number",
    min: overrides.min ?? 0,
    max: overrides.max ?? 50,
    step: overrides.step ?? 0.5,
    default: overrides.default ?? 0,
  };
}

export const SIM_CATEGORIES = [
  {
    id: "vertical-motion",
    title: "1D Vertical Motion – Gravity",
    description:
      "Objects moving straight up or down under constant gravitational acceleration.",
    type: "vertical",
    problems: [
      {
        id: "2.7-41",
        label: "2.7-41 – Ball thrown straight up (15.0 m/s)",
        engine: "vertical",
        moduleName: "problem_2_7_41",
        description:
          "Calculate the displacement and velocity at times of (a) 0.500, (b) 1.00, (c) 1.50, and (d) 2.00 s for a ball thrown straight up with an initial velocity of 15.0 m/s. Take the point of release to be y₀ = 0.",
        parameters: [makeV0Param({ default: 15 }), makeY0Param(), makeTimeJumpParam(3.5)],
      },
      {
        id: "2.7-42",
        label: "2.7-42 – Rock thrown straight down from a bridge",
        engine: "vertical",
        moduleName: "problem_2_7_42",
        description:
          "Calculate the displacement and velocity at times of (a) 0.500, (b) 1.00, (c) 1.50, (d) 2.00, and (e) 2.50 s for a rock thrown straight down with an initial velocity of 14.0 m/s from the Verrazano Narrows Bridge in New York City. The roadway of this bridge is 70.0 m above the water.",
        parameters: [
          makeV0Param({
            label:
              "Initial velocity v₀ (m/s, upward positive; negative is downward)",
            min: -50,
            max: 50,
            default: -14.0,
          }),
          makeY0Param({
            label: "Initial height y₀ (m)",
            max: 100,
            step: 1,
            default: 70.0,
          }),
          makeTimeJumpParam(4.0),
        ],
      },
      {
        id: "2.7-47",
        label: "2.7-47 – Rock thrown from a cliff",
        engine: "vertical",
        moduleName: "problem_2_7_47",
        description:
          "(a) Calculate the height of a cliff if it takes 2.35 s for a rock to hit the ground when it is thrown straight up from the cliff with an initial velocity of 8.00 m/s. (b) How long would it take to reach the ground if it is thrown straight down with the same speed?",
        parameters: [
          makeV0Param({
            label:
              "Initial velocity v₀ (m/s, upward positive; negative is downward)",
            min: -50,
            max: 50,
            default: 8.0,
          }),
          makeY0Param({
            label: "Cliff height y₀ (m)",
            max: 50,
            step: 0.1,
            default: 8.3,
          }),
          makeTimeJumpParam(3.0),
        ],
      },
      {
        id: "2.7-54",
        label: "2.7-54 – Ball passing a window",
        engine: "vertical",
        moduleName: "problem_2_7_54",
        description:
          "A ball is thrown straight up. It passes a 2.00-m-high window 7.50 m off the ground on its path up and takes 0.312 s to go past the window. What was the ball’s initial velocity?",
        parameters: [makeV0Param({ default: 14.5 }), makeY0Param({ max: 10, step: 0.1, default: 0.0 }), makeTimeJumpParam(3.0)],
      },
      {
        id: "2.7-57",
        label: "2.7-57 – Coin dropped from rising balloon",
        engine: "vertical",
        moduleName: "problem_2_7_57",
        description:
          "A coin is dropped from a hot-air balloon that is 300 m above the ground and rising at 10.0 m/s upward.",
        parameters: [
          makeV0Param({
            label: "Initial vertical speed v₀ (m/s)",
            min: -30,
            max: 30,
            default: 10,
          }),
          makeY0Param({
            label: "Release height y₀ (m)",
            max: 500,
            step: 5,
            default: 300,
          }),
          makeTimeJumpParam(10),
        ],
      },
    ],
  },

  {
    id: "average-velocity",
    title: "Average Velocity – 1D Motion",
    description:
      "Displacement vs. time, round trips, and average velocity problems in one dimension.",
    type: "avg-velocity",
    problems: [
      {
        id: "2.3-2",
        label: "2.3-2 – Person walking north then south",
        moduleName: null,
        description:
          "Straight forward/back walk: total distance, displacement, and average velocity." +
          ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
      {
        id: "2.3-3",
        label: "2.3-3 – Taxi cab city blocks",
        moduleName: null,
        description:
          "Motion on a grid of streets; several legs of a trip and resultant displacement." +
          ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
      {
        id: "2.3-5",
        label: "2.3-5 – Jogger on a straight path",
        moduleName: null,
        description:
          "Jogger runs outward and back along a straight trail." +
          ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
      {
        id: "2.3-9",
        label: "2.3-9 – Athlete on a track",
        moduleName: null,
        description:
          "Runner moves along a circular track: distance vs. displacement." +
          ANIM_NOT_IMPLEMENTED_SUFFIX,
      },

      // ✅ IMPLEMENTED
      {
        id: "2.3-11",
        label: "2.3-11 – Student driving to university",
        engine: "avg-velocity",
        moduleName: "problem_2_3_11",
        description:
          "A student drove to the university from their home and noted that the odometer reading of their car increased by 12.0 km. The trip took 18.0 min. (a) What was their average speed? (b) If the straight-line distance from their home to the university is 10.3 km in a direction 25.0º south of east, what was their average velocity? (c) If they returned home by the same path 7 h 30 min after they left, what were their average speed and velocity for the entire trip?",
        parameters: [
          {
            name: "distance_km",
            label: "Odometer distance (km)",
            inputType: "number",
            min: 0.1,
            max: 200,
            step: 0.1,
            default: 12.0,
          },
          {
            name: "time_to_uni_min",
            label: "Travel time to university (minutes)",
            inputType: "number",
            min: 0.1,
            max: 300,
            step: 0.1,
            default: 18.0,
          },
          {
            name: "displacement_km",
            label: "Straight-line displacement (km)",
            inputType: "number",
            min: 0.1,
            max: 200,
            step: 0.1,
            default: 10.3,
          },
          {
            name: "angle_deg",
            label: "Direction south of east (degrees)",
            inputType: "number",
            min: 0,
            max: 90,
            step: 0.1,
            default: 25.0,
          },
          {
            name: "total_round_trip_h",
            label: "Total round-trip time (hours)",
            inputType: "number",
            min: 0.1,
            max: 48,
            step: 0.25,
            default: 7.5,
          },
        ],
      },

      {
        id: "2.3-14",
        label: "2.3-14 – Quarterback motion on field",
        moduleName: null,
        description:
          "Forward, backward, then forward again; piecewise motion and average velocity." +
          ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
    ],
  },

  {
    id: "acceleration",
    title: "Constant Acceleration – 1D",
    description:
      "Vehicles starting and stopping with constant acceleration along a straight line.",
    type: "accel-1d",
    problems: [
      {
        id: "2.5-5",
        label: "2.5-5 – Car braking on highway",
        moduleName: null,
        description: "Car decelerates to a stop from highway speed." + ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
      {
        id: "2.5-9",
        label: "2.5-9 – Train speeding up from rest",
        moduleName: null,
        description: "Train leaves a station and accelerates up to cruising speed." + ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
      {
        id: "2.5-17",
        label: "2.5-17 – Bicycle with changing speed",
        moduleName: null,
        description: "Cyclist speeds up and slows down along a straight path." + ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
      {
        id: "2.5-23",
        label: "2.5-23 – Police car chase",
        moduleName: null,
        description: "Patrol car and speeding car motion compared over time." + ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
      {
        id: "2.5-33",
        label: "2.5-33 – Football player collision",
        moduleName: null,
        description: "Player colliding with padded goalpost and coming to rest." + ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
      {
        id: "2.5-36",
        label: "2.5-36 – Express train through station",
        moduleName: null,
        description: "Train decelerates as it passes through the station." + ANIM_NOT_IMPLEMENTED_SUFFIX,
      },
    ],
  },
];

// Dev-time validation so bad config shows up in the console early.
if (typeof window !== "undefined") {
  const allowedEngineTypes = new Set(getAllEngineTypes());
  const usedEngineTypes = new Set();
  const seenProblemIds = new Set();

  const VALID_INPUT_TYPES = new Set([
    "number",
    "select",
    "checkbox",
    "range",
    "text",
    undefined,
  ]);

  for (const cat of SIM_CATEGORIES) {
    const catLabel = `category "${cat.id}"`;

    if (!cat.id) {
      console.warn("[TrentKinetix] Category without id:", cat);
    }

    if (!cat.problems || !Array.isArray(cat.problems)) {
      console.warn("[TrentKinetix] Category has no problems array:", catLabel);
      continue;
    }

    const categoryEngineType = cat.type;
    if (categoryEngineType) {
      usedEngineTypes.add(categoryEngineType);
      if (!allowedEngineTypes.has(categoryEngineType)) {
        console.warn(
          "[TrentKinetix] Category uses unknown engine type:",
          categoryEngineType,
          "in",
          catLabel
        );
      }
    }

    for (const p of cat.problems) {
      const problemLabel = `${catLabel}, problem "${p.id}"`;

      if (seenProblemIds.has(p.id)) {
        console.warn("[TrentKinetix] Duplicate problem id:", p.id);
      }
      seenProblemIds.add(p.id);

      const engineType = p.engine || categoryEngineType;
      if (engineType) {
        usedEngineTypes.add(engineType);
        if (!allowedEngineTypes.has(engineType)) {
          console.warn(
            "[TrentKinetix] Problem uses unknown engine type:",
            engineType,
            "in",
            problemLabel
          );
        }
      } else if (p.moduleName) {
        console.warn(
          "[TrentKinetix] Problem with moduleName has no engine or category.type:",
          problemLabel
        );
      }

      if (p.parameters && !Array.isArray(p.parameters)) {
        console.warn(
          "[TrentKinetix] parameters is not an array for",
          problemLabel
        );
      }

      if (Array.isArray(p.parameters)) {
        for (const param of p.parameters) {
          if (!param || typeof param !== "object") {
            console.warn(
              "[TrentKinetix] Invalid parameter (not an object) in",
              problemLabel,
              param
            );
            continue;
          }

          if (!param.name || typeof param.name !== "string") {
            console.warn(
              "[TrentKinetix] Parameter missing valid 'name' in",
              problemLabel,
              param
            );
          }

          if (!param.label || typeof param.label !== "string") {
            console.warn(
              "[TrentKinetix] Parameter missing valid 'label' in",
              problemLabel,
              param
            );
          }

          if (!VALID_INPUT_TYPES.has(param.inputType)) {
            console.warn(
              "[TrentKinetix] Parameter has invalid inputType:",
              param.inputType,
              "in",
              problemLabel,
              param
            );
          }
        }
      }

      if (p.moduleName) {
        const pythonPath = `python/problems/${p.moduleName}.py`;
        fetch(pythonPath, { method: "HEAD" })
          .then((resp) => {
            if (!resp.ok) {
              console.warn(
                "[TrentKinetix] Python module not found (HTTP",
                resp.status,
                "):",
                pythonPath,
                "for",
                problemLabel
              );
            }
          })
          .catch((err) => {
            console.warn(
              "[TrentKinetix] Error checking Python module path:",
              pythonPath,
              "for",
              problemLabel,
              err
            );
          });
      }
    }
  }

  for (const engineType of allowedEngineTypes) {
    if (!usedEngineTypes.has(engineType)) {
      console.warn(
        "[TrentKinetix] Engine type is registered but not used by any category/problem:",
        engineType
      );
    }
  }
}
