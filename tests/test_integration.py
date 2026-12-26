"""Integration tests: need pytest-homeassistant-custom-component."""
import pytest
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.floormap.const import DOMAIN

IMG = "b" * 32 + ".png"


@pytest.fixture(autouse=True)
def _enable(enable_custom_integrations):
    yield


async def setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def map_payload(**kw):
    d = {
        "name": "Home", "image": IMG, "aspect": 1.5, "sidebar": {"show": True, "title": "Home"},
        "regions": [{"id": "r1", "area_id": "a1", "label": "Living", "rect": {"x": 0, "y": 0, "w": 40, "h": 40}}],
        "devices": [{"entity_id": "light.bar", "region_id": "r1", "x": 10, "y": 10}],
    }
    d.update(kw)
    return d


async def test_save_get_persist_and_sidebar(hass, hass_ws_client):
    await setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "floormap/save_map", "map": map_payload()})
    res = await ws.receive_json()
    assert res["success"], res
    assert res["result"]["id"] == "home"
    assert "floormap-home" in hass.data["frontend_panels"]
    await ws.send_json({"id": 2, "type": "floormap/get_map", "map_id": "home"})
    assert (await ws.receive_json())["result"]["regions"][0]["label"] == "Living"
    await ws.send_json({"id": 3, "type": "floormap/delete_map", "map_id": "home"})
    assert (await ws.receive_json())["success"]
    assert "floormap-home" not in hass.data["frontend_panels"]


async def test_overlap_rejected(hass, hass_ws_client):
    await setup(hass)
    ws = await hass_ws_client(hass)
    regions = [
        {"id": "r1", "area_id": None, "label": "", "rect": {"x": 0, "y": 0, "w": 50, "h": 50}},
        {"id": "r2", "area_id": None, "label": "", "rect": {"x": 25, "y": 25, "w": 50, "h": 50}},
    ]
    await ws.send_json({"id": 1, "type": "floormap/save_map", "map": map_payload(regions=regions, devices=[])})
    res = await ws.receive_json()
    assert not res["success"] and res["error"]["code"] == "invalid_map"


async def test_create_area_and_list_devices(hass, hass_ws_client):
    await setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "floormap/create_area", "name": "Piano Room"})
    area = (await ws.receive_json())["result"]
    assert ar.async_get(hass).async_get_area(area["area_id"])

    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(config_entry_id=entry.entry_id, identifiers={("test", "1")})
    dr.async_get(hass).async_update_device(dev.id, area_id=area["area_id"])
    reg = er.async_get(hass)
    via_device = reg.async_get_or_create("light", "test", "via", device_id=dev.id, suggested_object_id="via")
    direct = reg.async_get_or_create("switch", "test", "direct", suggested_object_id="direct")
    reg.async_update_entity(direct.entity_id, area_id=area["area_id"])
    hidden = reg.async_get_or_create("light", "test", "hid", device_id=dev.id, suggested_object_id="hid")
    reg.async_update_entity(hidden.entity_id, hidden_by=er.RegistryEntryHider.USER)

    await ws.send_json({"id": 2, "type": "floormap/area_devices", "area_id": area["area_id"]})
    ids = {d["entity_id"] for d in (await ws.receive_json())["result"]}
    assert ids == {via_device.entity_id, direct.entity_id}

    await ws.send_json({"id": 3, "type": "floormap/create_area", "name": "Piano Room"})
    assert (await ws.receive_json())["error"]["code"] == "exists"


async def test_non_admin_cannot_write(hass, hass_ws_client, hass_read_only_access_token):
    await setup(hass)
    ws = await hass_ws_client(hass, hass_read_only_access_token)
    await ws.send_json({"id": 1, "type": "floormap/save_map", "map": map_payload()})
    res = await ws.receive_json()
    assert not res["success"] and res["error"]["code"] == "unauthorized"
    await ws.send_json({"id": 2, "type": "floormap/list_maps"})
    assert (await ws.receive_json())["success"]  # reading is allowed


async def test_upload_and_serve(hass, hass_client, hass_admin_user):
    await setup(hass)
    client = await hass_client()
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 32
    res = await client.post("/api/floormap/upload", data=png, headers={"Content-Type": "image/png"})
    assert res.status == 200
    name = (await res.json())["image"]
    got = await client.get(f"/api/floormap/image/{name}")
    assert got.status == 200 and (await got.read()) == png
    bad = await client.post("/api/floormap/upload", data=b"<svg/>", headers={"Content-Type": "image/png"})
    assert bad.status == 415
    svg = await client.post("/api/floormap/upload", data=b"<svg/>", headers={"Content-Type": "image/svg+xml"})
    assert svg.status == 415
    assert (await client.get("/api/floormap/image/../../secrets.yaml")).status in (404, 400)
