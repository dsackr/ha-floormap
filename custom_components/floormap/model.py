"""Pure map validation: no Home Assistant imports so it is easy to test."""
from __future__ import annotations

import re
from typing import Any

_SLUG = re.compile(r"^[a-z0-9_]{1,64}$")
_ENTITY = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+$")
_IMAGE = re.compile(r"^[0-9a-f]{32}\.(png|jpg|webp|gif)$")
EPS = 1e-6
FIXTURE_TYPES = {
    "toilet", "sink", "ksink", "tub", "shower", "range", "fridge", "cabinet",
    "island", "bed", "nightstand", "table", "sofa", "washer",
}


class MapError(ValueError):
    """Raised when a map is invalid."""


def slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
    return slug[:64] or "map"


def _num(value: Any, label: str, lo: float = 0, hi: float = 100) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise MapError(f"{label} must be a number")
    if value < lo - EPS or value > hi + EPS:
        raise MapError(f"{label} must be between {lo} and {hi}")
    return float(min(max(value, lo), hi))


def rects_overlap(a: dict, b: dict) -> bool:
    """True when two percentage rectangles share area (touching edges is fine)."""
    return (
        a["x"] < b["x"] + b["w"] - EPS
        and b["x"] < a["x"] + a["w"] - EPS
        and a["y"] < b["y"] + b["h"] - EPS
        and b["y"] < a["y"] + a["h"] - EPS
    )


def rect_points(r: dict) -> list[list[float]]:
    return [[r["x"], r["y"]], [r["x"] + r["w"], r["y"]], [r["x"] + r["w"], r["y"] + r["h"]], [r["x"], r["y"] + r["h"]]]


def region_points(reg: dict) -> list[list[float]]:
    pts = reg.get("points")
    return pts if pts and len(pts) >= 3 else rect_points(reg["rect"])


def _bbox(pts):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return {"x": min(xs), "y": min(ys), "w": max(xs) - min(xs), "h": max(ys) - min(ys)}


def _cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def _on_segment(p, a, b):
    return (
        abs(_cross(a, b, p)) < 1e-7
        and min(a[0], b[0]) - EPS <= p[0] <= max(a[0], b[0]) + EPS
        and min(a[1], b[1]) - EPS <= p[1] <= max(a[1], b[1]) + EPS
    )


def _edges(pts):
    return [(pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts))]


def point_in_poly(px: float, py: float, pts) -> bool:
    """Boundary counts as inside."""
    if any(_on_segment((px, py), a, b) for a, b in _edges(pts)):
        return True
    inside = False
    j = len(pts) - 1
    for i in range(len(pts)):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def _strictly_inside(p, pts) -> bool:
    return point_in_poly(p[0], p[1], pts) and not any(_on_segment(p, a, b) for a, b in _edges(pts))


def _proper_cross(a, b, c, d) -> bool:
    d1, d2, d3, d4 = _cross(a, b, c), _cross(a, b, d), _cross(c, d, a), _cross(c, d, b)
    return ((d1 > EPS and d2 < -EPS) or (d1 < -EPS and d2 > EPS)) and (
        (d3 > EPS and d4 < -EPS) or (d3 < -EPS and d4 > EPS)
    )


def _centroid(pts):
    a = cx = cy = 0.0
    for (x0, y0), (x1, y1) in _edges(pts):
        f = x0 * y1 - x1 * y0
        a += f
        cx += (x0 + x1) * f
        cy += (y0 + y1) * f
    if abs(a) < 1e-9:
        b = _bbox(pts)
        return [b["x"] + b["w"] / 2, b["y"] + b["h"] / 2]
    return [cx / (3 * a), cy / (3 * a)]


def is_simple(pts) -> bool:
    if len(pts) < 3:
        return False
    e = _edges(pts)
    for i in range(len(e)):
        for j in range(i + 1, len(e)):
            adjacent = j == i + 1 or (i == 0 and j == len(e) - 1)
            if not adjacent and _proper_cross(*e[i], *e[j]):
                return False
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in e) / 2
    return abs(area) > 0.5


def polys_overlap(a, b) -> bool:
    """True when two polygons share area (touching edges or corners is fine)."""
    if not rects_overlap(_bbox(a), _bbox(b)):
        return False
    if any(_proper_cross(p, q, r, s) for p, q in _edges(a) for r, s in _edges(b)):
        return True

    def probes(pts):
        return [_centroid(pts), *pts, *[[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] for p, q in _edges(pts)]]

    return any(_strictly_inside(p, b) for p in probes(a)) or any(_strictly_inside(p, a) for p in probes(b))


def validate_map(data: dict, map_id: str | None = None) -> dict:
    """Return a cleaned copy of a map or raise MapError."""
    if not isinstance(data, dict):
        raise MapError("map must be an object")
    name = str(data.get("name", "")).strip()
    if not name or len(name) > 64:
        raise MapError("name is required (max 64 characters)")
    mid = map_id or data.get("id") or slugify(name)
    if not _SLUG.match(mid):
        raise MapError("invalid map id")
    image = data.get("image")
    if not isinstance(image, str) or not _IMAGE.match(image):
        raise MapError("image is required")
    theme = data.get("image_theme", "light")
    if theme not in ("light", "dark"):
        raise MapError("image_theme must be light or dark")
    # alt_image is a custom image for the *other* theme (dark_image is the old name).
    alt = data.get("alt_image") or data.get("dark_image")
    if alt in ("", None):
        alt = None
    elif not isinstance(alt, str) or not _IMAGE.match(alt):
        raise MapError("invalid alt_image")
    tune = int(_num(data.get("dark_tune", 50), "dark_tune"))
    aspect = _num(data.get("aspect", 1.0), "aspect", 0.05, 20)

    sidebar_in = data.get("sidebar") or {}
    sidebar = {
        "show": bool(sidebar_in.get("show", False)),
        "title": str(sidebar_in.get("title") or name)[:64],
        "icon": str(sidebar_in.get("icon") or "mdi:floor-plan")[:64],
    }

    regions: list[dict] = []
    seen_ids: set[str] = set()
    seen_areas: set[str] = set()
    for raw in data.get("regions") or []:
        rid = str(raw.get("id", ""))
        if not _SLUG.match(rid) or rid in seen_ids:
            raise MapError("region ids must be unique slugs")
        seen_ids.add(rid)
        pts_in = raw.get("points")
        if pts_in:
            if not isinstance(pts_in, list) or not 3 <= len(pts_in) <= 40:
                raise MapError("a room needs between 3 and 40 corners")
            points = []
            for pt in pts_in:
                if not isinstance(pt, (list, tuple)) or len(pt) != 2:
                    raise MapError("corners must be [x, y] pairs")
                points.append([_num(pt[0], "corner x"), _num(pt[1], "corner y")])
            if not is_simple(points):
                raise MapError("a room's outline can't cross itself")
            rect = _bbox(points)
        else:
            rect_in = raw.get("rect") or {}
            rect = {k: _num(rect_in.get(k), f"region {k}") for k in ("x", "y", "w", "h")}
            points = rect_points(rect)
        if rect["w"] < 1 or rect["h"] < 1:
            raise MapError("regions must be at least 1% wide and tall")
        if rect["x"] + rect["w"] > 100 + EPS or rect["y"] + rect["h"] > 100 + EPS:
            raise MapError("region extends past the image")
        hidden: list[list[list[float]]] = []
        for seg in raw.get("hidden_walls") or []:
            if not isinstance(seg, (list, tuple)) or len(seg) != 2 or len(hidden) >= 200:
                raise MapError("hidden walls must be [[x, y], [x, y]] pairs")
            if any(not isinstance(pt, (list, tuple)) or len(pt) != 2 for pt in seg):
                raise MapError("hidden walls must be [[x, y], [x, y]] pairs")
            hidden.append([[_num(pt[0], "wall x"), _num(pt[1], "wall y")] for pt in seg])
        fixtures: list[dict] = []
        for fx in raw.get("fixtures") or []:
            if not isinstance(fx, dict) or len(fixtures) >= 200 or fx.get("type") not in FIXTURE_TYPES:
                raise MapError("unknown fixture")
            rot = int(_num(fx.get("rot", 0), "fixture rotation", 0, 359)) % 360
            if rot not in (0, 90, 180, 270):
                raise MapError("fixtures rotate in 90 degree steps")
            fixtures.append(
                {
                    "type": fx["type"],
                    "x": _num(fx.get("x"), "fixture x"),
                    "y": _num(fx.get("y"), "fixture y"),
                    "w": _num(fx.get("w", 2), "fixture width", 0.5, 60),
                    "h": _num(fx.get("h", 2), "fixture depth", 0.5, 60),
                    "rot": rot,
                }
            )
        doors: list[dict] = []
        for dr in raw.get("doors") or []:
            if not isinstance(dr, dict) or len(doors) >= 50:
                raise MapError("a door needs a position, width and swing")
            doors.append(
                {
                    "x": _num(dr.get("x"), "door x"),
                    "y": _num(dr.get("y"), "door y"),
                    "w": _num(dr.get("w", 4), "door width", 0.5, 60),
                    "swing": "out" if dr.get("swing") == "out" else "in",
                    "hinge": 1 if dr.get("hinge") in (1, "1", True) else 0,
                }
            )
        area_id = raw.get("area_id") or None
        if area_id is not None:
            area_id = str(area_id)
            if area_id in seen_areas:
                raise MapError("an area can only be assigned to one region")
            seen_areas.add(area_id)
        for other in regions:
            if polys_overlap(points, region_points(other)):
                raise MapError("Rooms can't overlap")
        regions.append(
            {
                "id": rid,
                "area_id": area_id,
                "label": str(raw.get("label") or "")[:64],
                "rect": rect,
                "points": points,
                "hidden_walls": hidden,
                "doors": doors,
                "fixtures": fixtures,
            }
        )

    by_id = {r["id"]: r for r in regions}
    devices: list[dict] = []
    seen_ent: set[str] = set()
    for raw in data.get("devices") or []:
        ent = str(raw.get("entity_id", ""))
        if not _ENTITY.match(ent) or ent in seen_ent:
            raise MapError(f"invalid or duplicate device {ent!r}")
        seen_ent.add(ent)
        region = by_id.get(raw.get("region_id"))
        if region is None:
            raise MapError(f"device {ent} references an unknown region")
        x = _num(raw.get("x"), "device x")
        y = _num(raw.get("y"), "device y")
        if not point_in_poly(x, y, region["points"]):
            raise MapError(f"device {ent} must stay inside its room")
        devices.append({"entity_id": ent, "region_id": region["id"], "x": x, "y": y})

    return {
        "id": mid,
        "name": name,
        "image": image,
        "image_theme": theme,
        "alt_image": alt,
        "dark_tune": tune,
        "show_rooms": bool(data.get("show_rooms", False)),
        "plan_width_ft": _num(data.get("plan_width_ft", 80), "plan width (ft)", 10, 2000),
        "aspect": aspect,
        "sidebar": sidebar,
        "regions": regions,
        "devices": devices,
    }
