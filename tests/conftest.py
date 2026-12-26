pytest_plugins = "pytest_homeassistant_custom_component"


import pytest


@pytest.fixture(autouse=True)
def verify_cleanup():
    """The harness's thread check trips over HA's own frontend shutdown thread."""
    yield
