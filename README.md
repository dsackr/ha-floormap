# Floormap for Home Assistant

Draw rooms on **your own floor plan image**, place devices where they really are, and control your house by tapping a room to zoom in. A HACS integration: no YAML, no dashboard editing.

## Features
- **Setup editor** (admins only): upload a plan, click-drag (or touch) to mark rooms, adjust corners, no overlaps.
- **Rooms are HA areas**: pick an existing area or create a new one on the spot (it's created in Home Assistant).
- **Place devices**: every device already assigned to the area can be dragged onto the room.
- **Sidebar**: each saved map can get its own entry in the left navigation.
- **Zoom into a room** and control devices by touch:

| Device type | Tap / click | Double-tap | Right-click / long-press |
|---|---|---|---|
| light, switch, lock, fan, input_boolean | toggle | more-info | more-info |
| camera | snapshot | live stream | more-info |
| everything else (sensor, climate, media_player, ...) | more-info | more-info | more-info |

- **Light and dark**: dark mode is generated from the single image (with a tuning slider), or upload your own dark image.

## Install
1. HACS → Custom repositories → add `https://github.com/dsackr/ha-floormap` (category *Integration*) → download.
2. Restart Home Assistant (current stable release required).
3. Settings → Devices & services → Add integration → **Floormap** (one click).
4. Open **Floormap** in the sidebar (admins) → **New map**.

## How maps are stored
Maps live in Home Assistant's own storage (`.storage/floormap.maps`); images are saved in `<config>/floormap_images/` and served only to logged-in users. Only administrators can create or edit maps.

## Development
```
pip install pytest-homeassistant-custom-component
pytest tests
node --test tests/geometry.test.mjs
```
The plan for this project is an [Intent Map](docs/floormap-epic-map.html).
