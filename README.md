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

## Getting started

1. **Install** from the Marketplace/HACS (see below), restart Home Assistant, then go to **Settings → Devices & services → Add integration → Floormap**.
2. Open **Floormap** in the sidebar (admins only) and press **New map**.
3. **No floor plan image?** Choose **Build from my areas** instead: Floormap lays your Home Assistant areas out as rooms and you drag and resize them into shape.
4. **Floor plan**: upload one picture. Floormap works out whether it is a light or dark plan and generates the other theme; tweak the brightness or upload your own.
4. **Rooms**: drag a box around each room (on a phone, tap to drop a square and drag its corners). Right after drawing, pick the Home Assistant area, or create a new one. Rooms cannot overlap. Rooms aren't limited to rectangles: select a room, tap a **+** on a wall to add a corner, then drag a wall's bar to move it. Pulling out only part of a wall creates a step, so you can trace L-shapes and nooks. Drop a room on top of another and it snaps to the nearest free spot. Shift-click (or **Select several rooms**) to move rooms as a group. On maps that draw room outlines, right-click (or long-press) a wall and choose **Remove this wall**: the line disappears but the room's boundary stays.
   **Doors, scale and templates** (for maps that draw their own rooms): tap the small door marker on a wall to add a standard 3 ft door with its swing arc, drag it along any wall, and tap it to flip the swing or hinge. A click on empty space drops a 10 × 10 ft room; walls lock to half-foot steps while you drag and show the live size (set the real width of the plan under **Scale**). **Room templates** (half bath 5×6, full bath, kitchen with island/sink/range/cabinets, bedroom, laundry, closet, living, dining, garage) drop in sized, with fixtures and a door; add more fixtures to any room, then drag, rotate and resize them.
5. **Devices**: pick a room, then drag its devices onto the plan, tap a device then tap the plan, or press **Spread these out for me** and nudge them afterwards. Devices stay inside their own room. To take one off the map, select it and press **Remove from map**; it stays in its Home Assistant area.
6. **Finish**: name it, choose the sidebar title and icon, and save. It shows up in the sidebar for everyone.

Using it: tap a room to zoom in; tap a device to toggle it; double-tap, right-click or long-press for Home Assistant's own device dialog. Cameras show a snapshot on tap and the live feed on double-tap.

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
