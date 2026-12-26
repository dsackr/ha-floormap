"""Floormap: interactive floor plans for Home Assistant."""
from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .api import async_register_api
from .const import DOMAIN, PANEL_JS, STATIC_URL
from .store import MapStore

_LOGGER = logging.getLogger(__name__)
MANAGER_PATH = "floormap"


def _version(hass: HomeAssistant) -> str:
    return hass.data[DOMAIN]["version"]


async def _register_panel(hass, path, title, icon, config, admin):
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="floormap-panel",
        frontend_url_path=path,
        module_url=f"{STATIC_URL}/{PANEL_JS}?v={_version(hass)}",
        sidebar_title=title,
        sidebar_icon=icon,
        require_admin=admin,
        config=config,
        embed_iframe=False,
    )


def _remove_panel(hass, path):
    try:
        frontend.async_remove_panel(hass, path)
    except Exception:  # noqa: BLE001 - panel may not exist
        pass


async def async_sync_panels(hass: HomeAssistant) -> None:
    """Make the sidebar match the saved maps."""
    data = hass.data[DOMAIN]
    store: MapStore = data["store"]
    wanted = {
        f"floormap-{m['id']}": m
        for m in store.maps.values()
        if m["sidebar"]["show"]
    }
    for path in list(data["panels"]):
        if path not in wanted:
            _remove_panel(hass, path)
            data["panels"].discard(path)
    for path, m in wanted.items():
        if path in data["panels"]:
            _remove_panel(hass, path)  # refresh title/icon
        await _register_panel(
            hass, path, m["sidebar"]["title"], m["sidebar"]["icon"],
            {"map_id": m["id"]}, False,
        )
        data["panels"].add(path)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    store = MapStore(hass)
    await store.async_load()
    version = "0"
    try:
        import json

        version = json.loads((Path(__file__).parent / "manifest.json").read_text())["version"]
    except Exception:  # noqa: BLE001
        pass
    hass.data[DOMAIN] = {"store": store, "panels": set(), "version": version}

    await hass.http.async_register_static_paths(
        [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "frontend"), False)]
    )
    async_register_api(hass)
    await _register_panel(hass, MANAGER_PATH, "Floormap", "mdi:floor-plan", {"map_id": None}, True)
    await async_sync_panels(hass)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    data = hass.data.pop(DOMAIN, None)
    if data:
        for path in list(data["panels"]):
            _remove_panel(hass, path)
    _remove_panel(hass, MANAGER_PATH)
    return True
