# 2.7-42 – Rock thrown straight down (upward positive).

import builtins
import math

G = -9.81
GROUND_Y = 0.0


def _get_param(name, default):
    """Fetch a numeric parameter, using JS overrides if provided."""
    overrides = getattr(builtins, "tk_param_overrides", {}) or {}
    try:
        return float(overrides.get(name, default))
    except Exception:
        return float(default)


def _solve_ground_hit_time(y, vy, g, dt):
    """
    Solve y + vy t + 0.5 g t^2 = 0 for t ∈ [0, dt].
    Returns the root in the interval, or None if there isn’t one.
    """
    a = 0.5 * g
    b = vy
    c = y

    # Linear fallback
    if abs(a) < 1e-12:
        if abs(b) < 1e-12:
            return None
        t_lin = -c / b
        return t_lin if 0 <= t_lin <= dt else None

    disc = b * b - 4 * a * c
    if disc < 0:
        return None

    sqrt_disc = math.sqrt(disc)
    t1 = (-b - sqrt_disc) / (2 * a)
    t2 = (-b + sqrt_disc) / (2 * a)

    hits = [t for t in (t1, t2) if 0 <= t <= dt]
    return min(hits) if hits else None


def initial_state():
    """Initial state (v0 downwards, y0 above ground)."""
    v0 = _get_param("v0", -14.0)
    y0 = _get_param("y0", 70.0)

    return {
        "t": 0.0,
        "y": y0,
        "vy": v0,
        "done": False,
    }


def step(state, dt):
    """Advance one step; stop cleanly when the rock reaches y = 0."""
    if state is None:
        state = initial_state()

    if state.get("done"):
        return state

    t = float(state.get("t", 0.0))
    y = float(state.get("y", 0.0))
    vy = float(state.get("vy", 0.0))
    dt = float(dt)

    # If already sitting at ground, stay there.
    if y <= GROUND_Y and vy == 0.0:
        return {"t": t, "y": GROUND_Y, "vy": 0.0, "done": True}

    t_new = t + dt
    vy_new = vy + G * dt
    y_new = y + vy * dt + 0.5 * G * dt * dt

    # If we cross the ground inside this timestep, find the exact hit time.
    if y_new <= GROUND_Y < y:
        t_hit = _solve_ground_hit_time(y - GROUND_Y, vy, G, dt)
        if t_hit is None:
            # Couldn’t solve cleanly — clamp at end of step.
            return {"t": t_new, "y": GROUND_Y, "vy": 0.0, "done": True}

        t_exact = t + t_hit
        return {
            "t": t_exact,
            "y": GROUND_Y,
            "vy": 0.0,
            "done": True,
        }

    # If we overshoot or tunnel through the ground, clamp.
    if y_new <= GROUND_Y:
        return {"t": t_new, "y": GROUND_Y, "vy": 0.0, "done": True}

    # Regular motion
    return {
        "t": t_new,
        "y": y_new,
        "vy": vy_new,
        "done": False,
    }
