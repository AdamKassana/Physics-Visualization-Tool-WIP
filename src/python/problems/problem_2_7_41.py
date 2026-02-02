# 2.7-41 – Ball thrown straight up.
G = 9.81

PROBLEM_ID = "2.7-41"
PROBLEM_NAME = "Ball thrown straight up (15.0 m/s)"

try:
    # In Pyodide, JS passes overrides via builtins.tk_param_overrides.
    import builtins
except Exception:
    builtins = None


def _get_param(name, default):
    """Read a numeric parameter, using JS overrides if available."""
    if builtins is not None:
        try:
            overrides = getattr(builtins, "tk_param_overrides", {}) or {}
            return float(overrides.get(name, default))
        except Exception:
            pass
    return float(default)


def _time_to_ground(y0, v0):
    """
    Time until y(t) hits 0 for
      y(t) = y0 + v0 t - 0.5 G t^2.
    Returns the positive root if it exists.
    """
    a = 0.5 * G
    b = -v0
    c = -y0
    disc = b * b - 4 * a * c
    if disc <= 0:
        return 0.0

    import math

    t1 = (-b + math.sqrt(disc)) / (2 * a)
    t2 = (-b - math.sqrt(disc)) / (2 * a)
    candidates = [t for t in (t1, t2) if t > 1e-6]
    return max(candidates) if candidates else 0.0


def initial_state():
    """State at t = 0 (upward positive)."""
    y0 = _get_param("y0", 0.0)
    v0 = _get_param("v0", 15.0)
    t_max = _time_to_ground(y0, v0)

    return {
      "y": y0,
      "vy": v0,
      "t": 0.0,
      "t_max": float(t_max),
      "done": False,
    }


def step(state, dt):
    """
    Advance by dt with constant acceleration.
    Once t reaches t_max, snap to the ground and stop.
    """
    if state.get("done"):
        return state

    y = float(state["y"])
    vy = float(state["vy"])
    t = float(state["t"])
    t_max = float(state.get("t_max", 0.0))

    t_new = t + dt

    # y += v dt - 0.5 g dt^2, v += -g dt
    y_new = y + vy * dt - 0.5 * G * dt * dt
    vy_new = vy - G * dt

    if t_max > 0.0 and t_new >= t_max:
        t_new = t_max
        y_new = 0.0
        vy_new = 0.0
        done = True
    else:
        done = False

    return {
      "y": y_new,
      "vy": vy_new,
      "t": t_new,
      "t_max": t_max,
      "done": done,
    }
