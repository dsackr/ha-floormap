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


def test_polygon_room_with_notch():
    regions = base()["regions"]
    # L-shaped room wraps around the notch where a second room sits.
    regions[0]["points"] = [[0, 0], [50, 0], [50, 20], [30, 20], [30, 50], [0, 50]]
    regions[1]["rect"] = {"x": 30, "y": 20, "w": 20, "h": 30}
    out = model.validate_map(base(regions=regions))
    assert out["regions"][0]["rect"] == {"x": 0, "y": 0, "w": 50, "h": 50}
    assert len(out["regions"][0]["points"]) == 6


def test_polygon_overlap_and_self_crossing_rejected():
    regions = base()["regions"]
    regions[0]["points"] = [[0, 0], [50, 0], [50, 20], [30, 20], [30, 50], [0, 50]]
    regions[1]["rect"] = {"x": 25, "y": 25, "w": 20, "h": 20}
    with pytest.raises(model.MapError):
        model.validate_map(base(regions=regions))
    regions = base()["regions"]
    regions[0]["points"] = [[0, 0], [10, 10], [10, 0], [0, 10]]
    with pytest.raises(model.MapError):
        model.validate_map(base(regions=regions))


def test_device_must_be_inside_polygon():
    regions = base()["regions"]
    regions[0]["points"] = [[0, 0], [50, 0], [50, 20], [30, 20], [30, 50], [0, 50]]
    regions[1]["rect"] = {"x": 30, "y": 20, "w": 20, "h": 30}
    bad = base(regions=regions, devices=[{"entity_id": "light.x", "region_id": "r1", "x": 40, "y": 40}])
    with pytest.raises(model.MapError):
        model.validate_map(bad)
    ok = base(regions=regions, devices=[{"entity_id": "light.x", "region_id": "r1", "x": 10, "y": 40}])
    assert model.validate_map(ok)["devices"]


def test_show_rooms_flag_round_trips():
    assert model.validate_map(base())["show_rooms"] is False
    assert model.validate_map(base(show_rooms=True))["show_rooms"] is True


def test_hidden_walls_roundtrip_and_validation():
    d = base()
    d["regions"][0]["hidden_walls"] = [[[0, 0], [50, 0]]]
    out = model.validate_map(d)
    assert out["regions"][0]["hidden_walls"] == [[[0, 0], [50, 0]]]
    assert out["regions"][1]["hidden_walls"] == []
    assert model.validate_map(out) == out
    d["regions"][0]["hidden_walls"] = [[[0, 0]]]
    with pytest.raises(model.MapError):
        model.validate_map(d)


def test_doors_validated_and_normalised():
    d = base()
    d["regions"][0]["doors"] = [{"x": 10, "y": 0, "w": 4, "swing": "out", "hinge": 1}, {"x": 20, "y": 0}]
    out = model.validate_map(d)
    assert out["regions"][0]["doors"][0] == {"x": 10, "y": 0, "w": 4, "swing": "out", "hinge": 1}
    assert out["regions"][0]["doors"][1]["swing"] == "in" and out["regions"][0]["doors"][1]["hinge"] == 0
    assert out["regions"][1]["doors"] == [] and model.validate_map(out) == out
    d["regions"][0]["doors"] = [{"x": 500, "y": 0}]
    with pytest.raises(model.MapError):
        model.validate_map(d)


def test_plan_width_default_and_limits():
    assert model.validate_map(base())["plan_width_ft"] == 80
    assert model.validate_map(base(plan_width_ft=64.5))["plan_width_ft"] == 64.5
    with pytest.raises(model.MapError):
        model.validate_map(base(plan_width_ft=2))


def test_fixtures_validated():
    d = base()
    d["regions"][0]["fixtures"] = [{"type": "toilet", "x": 5, "y": 5, "w": 1.5, "h": 2.3, "rot": 180}]
    out = model.validate_map(d)
    assert out["regions"][0]["fixtures"][0]["rot"] == 180 and out["regions"][1]["fixtures"] == []
    assert model.validate_map(out) == out
    d["regions"][0]["fixtures"] = [{"type": "ufo", "x": 1, "y": 1}]
    with pytest.raises(model.MapError):
        model.validate_map(d)
    d["regions"][0]["fixtures"] = [{"type": "sink", "x": 1, "y": 1, "rot": 45}]
    with pytest.raises(model.MapError):
        model.validate_map(d)
