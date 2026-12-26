import importlib.util
import pathlib
import pytest

spec = importlib.util.spec_from_file_location(
    "floormap_model", pathlib.Path(__file__).parent.parent / "custom_components/floormap/model.py"
)
model = importlib.util.module_from_spec(spec)
spec.loader.exec_module(model)

IMG = "a" * 32 + ".png"


def base(**kw):
    d = {
        "name": "Home", "image": IMG, "aspect": 1.5,
        "sidebar": {"show": True},
        "regions": [
            {"id": "r1", "area_id": "living_room", "label": "Living", "rect": {"x": 0, "y": 0, "w": 50, "h": 50}},
            {"id": "r2", "area_id": "kitchen", "label": "Kitchen", "rect": {"x": 50, "y": 0, "w": 50, "h": 50}},
        ],
        "devices": [{"entity_id": "light.bar", "region_id": "r1", "x": 10, "y": 10}],
    }
    d.update(kw)
    return d


def test_valid_map_roundtrip():
    out = model.validate_map(base())
    assert out["id"] == "home"
    assert out["sidebar"]["title"] == "Home" and out["sidebar"]["icon"] == "mdi:floor-plan"
    assert out["dark_tune"] == 50 and out["alt_image"] is None and out["image_theme"] == "light"
    assert model.validate_map(out) == out  # idempotent


def test_overlapping_regions_rejected():
    regions = base()["regions"]
    regions[1]["rect"] = {"x": 40, "y": 10, "w": 30, "h": 30}
    with pytest.raises(model.MapError, match="overlap"):
        model.validate_map(base(regions=regions))


def test_touching_regions_allowed():
    model.validate_map(base())


def test_area_assigned_once():
    regions = base()["regions"]
    regions[1]["area_id"] = "living_room"
    with pytest.raises(model.MapError, match="one region"):
        model.validate_map(base(regions=regions))


def test_device_must_be_inside_its_room():
    with pytest.raises(model.MapError, match="inside"):
        model.validate_map(base(devices=[{"entity_id": "light.bar", "region_id": "r1", "x": 80, "y": 10}]))


def test_device_unknown_region_and_duplicates():
    with pytest.raises(model.MapError):
        model.validate_map(base(devices=[{"entity_id": "light.bar", "region_id": "zzz", "x": 1, "y": 1}]))
    dup = {"entity_id": "light.bar", "region_id": "r1", "x": 1, "y": 1}
    with pytest.raises(model.MapError):
        model.validate_map(base(devices=[dup, dup]))


@pytest.mark.parametrize("image", [None, "", "../etc/passwd", "x.png", "a" * 32 + ".svg"])
def test_bad_image_rejected(image):
    with pytest.raises(model.MapError):
        model.validate_map(base(image=image))


def test_region_out_of_bounds_and_tiny():
    with pytest.raises(model.MapError):
        model.validate_map(base(regions=[{"id": "r1", "rect": {"x": 90, "y": 0, "w": 30, "h": 10}}]))
    with pytest.raises(model.MapError):
        model.validate_map(base(regions=[{"id": "r1", "rect": {"x": 0, "y": 0, "w": 0.2, "h": 10}}]))


def test_slugify():
    assert model.slugify("Dale's House!") == "dale_s_house"
    assert model.slugify("???") == "map"


def test_image_theme_and_legacy_dark_image():
    out = model.validate_map(base(image_theme="dark"))
    assert out["image_theme"] == "dark"
    legacy = model.validate_map(base(dark_image="c" * 32 + ".jpg"))
    assert legacy["alt_image"] == "c" * 32 + ".jpg"
    with pytest.raises(model.MapError):
        model.validate_map(base(image_theme="sepia"))
