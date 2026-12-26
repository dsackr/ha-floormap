"""Pure map validation: no Home Assistant imports so it is easy to test."""
from __future__ import annotations

import re
from typing import Any

_SLUG = re.compile(r"^[a-z0-9_]{1,64}$")
_ENTITY = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+$")
_IMAGE = re.compile(r"^[0-9a-f]{32}\.(png|jpg|webp|gif)$")
EPS = 1e-6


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
        rect_in = raw.get("rect") or {}
        rect = {k: _num(rect_in.get(k), f"region {k}") for k in ("x", "y", "w", "h")}
        if rect["w"] < 1 or rect["h"] < 1:
            raise MapError("regions must be at least 1% wide and tall")
        if rect["x"] + rect["w"] > 100 + EPS or rect["y"] + rect["h"] > 100 + EPS:
            raise MapError("region extends past the image")
        area_id = raw.get("area_id") or None
        if area_id is not None:
            area_id = str(area_id)
            if area_id in seen_areas:
                raise MapError("an area can only be assigned to one region")
            seen_areas.add(area_id)
        for other in regions:
            if rects_overlap(rect, other["rect"]):
                raise MapError("Rooms can't overlap")
        regions.append(
            {
                "id": rid,
                "area_id": area_id,
                "label": str(raw.get("label") or "")[:64],
                "rect": rect,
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
        r = region["rect"]
        if not (r["x"] - EPS <= x <= r["x"] + r["w"] + EPS and r["y"] - EPS <= y <= r["y"] + r["h"] + EPS):
            raise MapError(f"device {ent} must stay inside its room")
        devices.append({"entity_id": ent, "region_id": region["id"], "x": x, "y": y})

    return {
        "id": mid,
        "name": name,
        "image": image,
        "image_theme": theme,
        "alt_image": alt,
        "dark_tune": tune,
        "aspect": aspect,
        "sidebar": sidebar,
        "regions": regions,
        "devices": devices,
    }
