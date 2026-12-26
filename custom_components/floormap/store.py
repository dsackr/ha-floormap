"""Persistent storage for maps."""
from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN, STORAGE_KEY, STORAGE_VERSION
from .model import MapError, slugify, validate_map


class MapStore:
    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.maps: dict[str, dict] = {}

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self.maps = data.get("maps", {})

    async def _save(self) -> None:
        await self._store.async_save({"maps": self.maps})

    def list(self) -> list[dict]:
        return [
            {"id": m["id"], "name": m["name"], "sidebar": m["sidebar"], "image": m["image"]}
            for m in self.maps.values()
        ]

    def get(self, map_id: str) -> dict | None:
        return self.maps.get(map_id)

    async def async_save_map(self, data: dict) -> dict:
        map_id = data.get("id")
        if not map_id:
            base = slugify(str(data.get("name", "")))
            map_id, n = base, 2
            while map_id in self.maps:
                map_id, n = f"{base}_{n}", n + 1
        cleaned = validate_map(data, map_id)
        self.maps[map_id] = cleaned
        await self._save()
        return cleaned

    async def async_delete(self, map_id: str) -> bool:
        if map_id not in self.maps:
            return False
        del self.maps[map_id]
        await self._save()
        return True

    def referenced_images(self) -> set[str]:
        out: set[str] = set()
        for m in self.maps.values():
            out.add(m["image"])
            for key in ("alt_image", "dark_image"):
                if m.get(key):
                    out.add(m[key])
        return out


__all__ = ["MapStore", "MapError", "DOMAIN"]
