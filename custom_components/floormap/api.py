"""Websocket commands and image HTTP views."""
from __future__ import annotations

import uuid
from pathlib import Path

import voluptuous as vol
from aiohttp import web

from homeassistant.components import websocket_api
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import device_registry as dr

from .const import (
    ALLOWED_IMAGE_TYPES, DOMAIN, IMAGE_DIR, IMAGE_URL, MAX_IMAGE_BYTES, UPLOAD_URL,
)
from .model import MapError

_MAGIC = {
    "png": (b"\x89PNG\r\n\x1a\n",),
    "jpg": (b"\xff\xd8\xff",),
    "gif": (b"GIF87a", b"GIF89a"),
}


def _sniff_ok(ext: str, body: bytes) -> bool:
    if ext == "webp":
        return body[:4] == b"RIFF" and body[8:12] == b"WEBP"
    return any(body.startswith(m) for m in _MAGIC[ext])


def _data(hass: HomeAssistant) -> dict:
    return hass.data[DOMAIN]


def _image_dir(hass: HomeAssistant) -> Path:
    return Path(hass.config.path(IMAGE_DIR))


@callback
def async_register_api(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_list_maps)
    websocket_api.async_register_command(hass, ws_get_map)
    websocket_api.async_register_command(hass, ws_save_map)
    websocket_api.async_register_command(hass, ws_delete_map)
    websocket_api.async_register_command(hass, ws_list_areas)
    websocket_api.async_register_command(hass, ws_create_area)
    websocket_api.async_register_command(hass, ws_area_devices)
    hass.http.register_view(ImageView(hass))
    hass.http.register_view(UploadView(hass))


@websocket_api.websocket_command({vol.Required("type"): "floormap/list_maps"})
@callback
def ws_list_maps(hass, connection, msg):
    connection.send_result(msg["id"], _data(hass)["store"].list())


@websocket_api.websocket_command(
    {vol.Required("type"): "floormap/get_map", vol.Required("map_id"): str}
)
@callback
def ws_get_map(hass, connection, msg):
    found = _data(hass)["store"].get(msg["map_id"])
    if found is None:
        connection.send_error(msg["id"], "not_found", "Map not found")
        return
    connection.send_result(msg["id"], found)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "floormap/save_map", vol.Required("map"): dict}
)
@websocket_api.async_response
async def ws_save_map(hass, connection, msg):
    from . import async_sync_panels

    try:
        saved = await _data(hass)["store"].async_save_map(msg["map"])
    except MapError as err:
        connection.send_error(msg["id"], "invalid_map", str(err))
        return
    await async_sync_panels(hass)
    await hass.async_add_executor_job(_prune_images, hass)
    connection.send_result(msg["id"], saved)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "floormap/delete_map", vol.Required("map_id"): str}
)
@websocket_api.async_response
async def ws_delete_map(hass, connection, msg):
    from . import async_sync_panels

    if not await _data(hass)["store"].async_delete(msg["map_id"]):
        connection.send_error(msg["id"], "not_found", "Map not found")
        return
    await async_sync_panels(hass)
    await hass.async_add_executor_job(_prune_images, hass)
    connection.send_result(msg["id"], {"deleted": True})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "floormap/list_areas"})
@callback
def ws_list_areas(hass, connection, msg):
    areas = ar.async_get(hass).async_list_areas()
    connection.send_result(
        msg["id"],
        sorted(
            ({"area_id": a.id, "name": a.name} for a in areas),
            key=lambda a: a["name"].lower(),
        ),
    )


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "floormap/create_area", vol.Required("name"): vol.All(str, vol.Length(min=1, max=64))}
)
@callback
def ws_create_area(hass, connection, msg):
    registry = ar.async_get(hass)
    name = msg["name"].strip()
    if registry.async_get_area_by_name(name):
        connection.send_error(msg["id"], "exists", "An area with that name already exists")
        return
    area = registry.async_create(name)
    connection.send_result(msg["id"], {"area_id": area.id, "name": area.name})


_PLACEABLE = {
    "light", "switch", "lock", "fan", "cover", "climate", "camera", "media_player",
    "vacuum", "input_boolean", "humidifier", "siren", "valve", "water_heater",
    "alarm_control_panel", "remote", "lawn_mower",
}
_USEFUL_BINARY = {
    "door", "window", "motion", "occupancy", "presence", "garage_door", "opening",
    "lock", "smoke", "moisture", "gas", "carbon_monoxide",
}


def _useful_sensor(hass, entry) -> bool:
    """Keep door/motion-style binary sensors and temperature sensors."""
    if entry.domain not in ("binary_sensor", "sensor"):
        return False
    state = hass.states.get(entry.entity_id)
    cls = (state.attributes.get("device_class") if state else None) or entry.device_class or entry.original_device_class
    if entry.domain == "binary_sensor":
        return cls in _USEFUL_BINARY
    return cls == "temperature"


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "floormap/area_devices", vol.Required("area_id"): str}
)
@callback
def ws_area_devices(hass, connection, msg):
    area_id = msg["area_id"]
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    out = []
    for entry in ent_reg.entities.values():
        if entry.disabled_by or entry.hidden_by:
            continue
        if entry.entity_category is not None:
            continue  # config/diagnostic entities are noise on a floor plan
        if entry.domain not in _PLACEABLE and not _useful_sensor(hass, entry):
            continue
        entity_area = entry.area_id
        if entity_area is None and entry.device_id:
            device = dev_reg.async_get(entry.device_id)
            entity_area = device.area_id if device else None
        if entity_area != area_id:
            continue
        state = hass.states.get(entry.entity_id)
        name = (
            (state.attributes.get("friendly_name") if state else None)
            or entry.name or entry.original_name or entry.entity_id
        )
        out.append({"entity_id": entry.entity_id, "name": name, "domain": entry.domain})
    out.sort(key=lambda d: d["name"].lower())
    connection.send_result(msg["id"], out)


def _prune_images(hass: HomeAssistant) -> None:
    directory = _image_dir(hass)
    if not directory.is_dir():
        return
    keep = _data(hass)["store"].referenced_images()
    for path in directory.iterdir():
        if path.name not in keep and path.is_file():
            # Keep very recent uploads: the editor may not have saved yet.
            if path.stat().st_mtime < _now() - 3600:
                path.unlink(missing_ok=True)


def _now() -> float:
    import time

    return time.time()


class ImageView(HomeAssistantView):
    url = IMAGE_URL + "/{name}"
    name = "api:floormap:image"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def get(self, request: web.Request, name: str) -> web.StreamResponse:
        import re

        if not re.fullmatch(r"[0-9a-f]{32}\.(png|jpg|webp|gif)", name):
            return web.Response(status=404)
        path = _image_dir(self.hass) / name
        if not await self.hass.async_add_executor_job(path.is_file):
            return web.Response(status=404)
        return web.FileResponse(path, headers={"Cache-Control": "private, max-age=86400"})


class UploadView(HomeAssistantView):
    url = UPLOAD_URL
    name = "api:floormap:upload"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def post(self, request: web.Request) -> web.Response:
        user = request.get("hass_user")
        if user is None or not user.is_admin:
            return web.json_response({"error": "admin_required"}, status=403)
        ctype = request.content_type
        ext = ALLOWED_IMAGE_TYPES.get(ctype)
        if ext is None:
            return web.json_response({"error": "unsupported_type"}, status=415)
        if request.content_length and request.content_length > MAX_IMAGE_BYTES:
            return web.json_response({"error": "too_large"}, status=413)
        body = await request.read()
        if len(body) > MAX_IMAGE_BYTES:
            return web.json_response({"error": "too_large"}, status=413)
        if not _sniff_ok(ext, body):
            return web.json_response({"error": "not_an_image"}, status=415)
        name = f"{uuid.uuid4().hex}.{ext}"
        directory = _image_dir(self.hass)

        def _write() -> None:
            directory.mkdir(parents=True, exist_ok=True)
            (directory / name).write_bytes(body)

        await self.hass.async_add_executor_job(_write)
        return web.json_response({"image": name})
