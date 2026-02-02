# 2.7-54 – Ball passing a window (upward positive).

import builtins

G = -9.81
GROUND_Y = 0.0


def _get_param(name, default):
    """Numeric parameter with optional JS override."""
    overrides = getattr(builtins, "tk_param_overrides", {}) or {}
    try:
        return float(overrides.get(name, default))
    except Exception:
        return float(default)


def initial_state():
    """State at t = 0 when the ball is released."""
    v0 = _get_param("v0", 14.5)
    y0 = _get_param("y0", 0.0)

    return {
        "t": 0.0,
        "y": y0,
        "vy": v0,
        "done": False,
    }


def step(state, dt):
    """Advance one step; stop cleanly when the ball hits the ground."""
    t = float(state.get("t", 0.0))
    y = float(state.get("y", 0.0))
    vy = float(state.get("vy", 0.0))

    if state.get("done"):
        return state

    t_new = t + dt
    vy_new = vy + G * dt
    y_new = y + vy * dt + 0.5 * G * dt * dt

    # Detect crossing y = 0 from above within this step.
    if y > GROUND_Y and y_new <= GROUND_Y and vy_new <= 0.0:
        a = 0.5 * G
        b = vy
        c = y - GROUND_Y

        disc = b * b - 4.0 * a * c
        if disc >= 0.0:
            sqrt_disc = disc ** 0.5
            tau1 = (-b + sqrt_disc) / (2.0 * a)
            tau2 = (-b - sqrt_disc) / (2.0 * a)

            candidates = [
                tau
                for tau in (tau1, tau2)
                if 0.0 <= tau <= dt and tau == tau  # filter NaN
            ]
            if candidates:
                tau = max(candidates)
                t_new = t + tau
                vy_new = vy + G * tau
                y_new = GROUND_Y

        return {
            "t": t_new,
            "y": y_new,
            "vy": vy_new,
            "done": True,
        }

    return {
        "t": t_new,
        "y": y_new,
        "vy": vy_new,
        "done": False,
    }
