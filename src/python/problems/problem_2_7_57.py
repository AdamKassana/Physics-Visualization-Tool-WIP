# 2.7-57 – Coin dropped from a rising balloon.

G = 9.81

PROBLEM_ID = "2.7-57"
PROBLEM_NAME = "Coin dropped from rising balloon"

try:
    # In Pyodide, JS passes overrides via builtins.tk_param_overrides.
    import builtins
except Exception:
    builtins = None


def _get_param(name, default):
    """Numeric parameter with optional JS override."""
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
    Returns the positive root, or 0 if none.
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
    """State at t = 0 when the coin is released."""
    y0 = _get_param("y0", 300.0)
    v0 = _get_param("v0", 10.0)

    t_max = _time_to_ground(y0, v0)

    return {
        "y": y0,
        "vy": v0,
        "t": 0.0,
        "t_max": float(t_max),
        "done": False,
    }


def step(state, dt):
    """Advance by dt and snap to ground at t_max."""
    if state.get("done"):
        return state

    y = float(state["y"])
    vy = float(state["vy"])
    t = float(state["t"])
    t_max = float(state.get("t_max", 0.0))

    t_new = t + dt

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
