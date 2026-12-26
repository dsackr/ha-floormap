"""Constants for Floormap."""
DOMAIN = "floormap"
STORAGE_KEY = "floormap.maps"
STORAGE_VERSION = 1
IMAGE_DIR = "floormap_images"
STATIC_URL = "/floormap_static"
IMAGE_URL = "/api/floormap/image"
UPLOAD_URL = "/api/floormap/upload"
PANEL_JS = "floormap-panel.js"
MAX_IMAGE_BYTES = 25 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
}
