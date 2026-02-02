# 2.7-47 – Rock thrown from a cliff (upward positive, ground at y = 0).

G = 9.81
GROUND_Y = 0.0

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
    import math

    a = -0.5 * G
    b = v0
    c = y0

    disc = b * b - 4.0 * a * c
    if disc <= 0.0:
        return 0.0

    sqrt_disc = math.sqrt(disc)
    t1 = (-b + sqrt_disc) / (2.0 * a)
    t2 = (-b - sqrt_disc) / (2.0 * a)

    candidates = [t for t in (t1, t2) if t > 1e-6]
    return max(candidates) if candidates else 0.0


def _solve_ground_hit_substep(y, vy, dt):
    """
    Solve y + vy τ - 0.5 G τ^2 = 0 for τ ∈ [0, dt].
    Returns τ if there is a root in that interval, else None.
    """
    import math

    a = -0.5 * G
    b = vy
    c = y

    if abs(a) < 1e-12:
        if abs(b) < 1e-12:
            return None
        t_lin = -c / b
        return t_lin if 0.0 <= t_lin <= dt else None

    disc = b * b - 4.0 * a * c
    if disc < 0.0:
        return None

    sqrt_disc = math.sqrt(disc)
    t1 = (-b + sqrt_disc) / (2.0 * a)
    t2 = (-b - sqrt_disc) / (2.0 * a)

    candidates = [tau for tau in (t1, t2) if 0.0 <= tau <= dt]
    if not candidates:
        return None

    # For projectile motion, the later root is the ground contact in this step.
    return max(candidates)


def initial_state():
    """
    Rock thrown from a cliff:
      y0 > 0 (cliff height),
      v0 can be up or down.
    """
    y0 = _get_param("y0", 8.3)
    v0 = _get_param("v0", 5.0)

    t_max = _time_to_ground(y0, v0)

    return {
        "y": float(y0),
        "vy": float(v0),
        "t": 0.0,
        "t_max": float(t_max),
        "done": False,
    }


def step(state, dt):
    """
    Advance by dt with constant downward acceleration,
    snapping exactly to y = 0 when we hit the ground.
    """
    if state is None:
        state = initial_state()

    if state.get("done"):
        return state

    y = float(state.get("y", 0.0))
    vy = float(state.get("vy", 0.0))
    t = float(state.get("t", 0.0))
    t_max = float(state.get("t_max", 0.0))
    dt = float(dt)

    # Already parked on the ground.
    if y <= GROUND_Y and vy == 0.0:
        return {
            "y": GROUND_Y,
            "vy": 0.0,
            "t": t,
            "t_max": t_max or t,
            "done": True,
        }

    # Euler step under a = -G (upward positive).
    t_new = t + dt
    vy_new = vy - G * dt
    y_new = y + vy * dt - 0.5 * G * dt * dt

    # Crossed the ground during this step.
    if y > GROUND_Y and y_new <= GROUND_Y and vy_new <= 0.0:
        tau = _solve_ground_hit_substep(y, vy, dt)
        if tau is None:
            # Couldn’t solve neatly; clamp at end of step.
            return {
                "y": GROUND_Y,
                "vy": 0.0,
                "t": t_new,
                "t_max": t_max or t_new,
                "done": True,
            }

        t_exact = t + tau
        return {
            "y": GROUND_Y,
            "vy": 0.0,
            "t": t_exact,
            "t_max": t_max or t_exact,
            "done": True,
        }

    # Defensive clamp for tunneling / overshoot.
    if y_new <= GROUND_Y:
        return {
            "y": GROUND_Y,
            "vy": 0.0,
            "t": t_new,
            "t_max": t_max or t_new,
            "done": True,
        }

    # Still in flight.
    return {
        "y": y_new,
        "vy": vy_new,
        "t": t_new,
        "t_max": t_max,
        "done": False,
    }
