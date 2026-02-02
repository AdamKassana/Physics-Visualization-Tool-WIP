import math

def solve(p):
    distance = p["distance"]           # km
    time_min = p["time"]               # min
    displacement = p["disp"]           # km
    angle_deg = p["angle"]             # degrees
    total_time_hr = p["total_time"]    # hours

    time_hr = time_min / 60.0

    avg_speed = distance / time_hr

    angle = math.radians(angle_deg)
    vx = (displacement * math.cos(angle)) / time_hr
    vy = -(displacement * math.sin(angle)) / time_hr

    v_mag = math.sqrt(vx * vx + vy * vy)

    round_trip_distance = distance * 2
    avg_speed_round = round_trip_distance / total_time_hr

    return {
        "avg_speed": avg_speed,
        "vx": vx,
        "vy": vy,
        "v_mag": v_mag,
        "angle": angle_deg,
        "avg_speed_round": avg_speed_round
    }
