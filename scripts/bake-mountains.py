"""Bake the Gaea mountain maps into assets the game can load.

Reads the 8192 float TIFFs in 3d_models/Mountains and writes a height
grid plus albedo, normal and roughness maps to src/assets/mountains.

The full maps are HEIGHT_SIZE (close). MID_SIZE is the middle band.
The *-far files are the coarse set used in the distance.
"""

from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
TEXTURE = ROOT / "3d_models" / "Mountains" / "Texture" / "Texture"
OUT = ROOT / "src" / "assets" / "mountains"
HEIGHT_SIZE = 4096
MID_SIZE = 4096
FAR_SIZE = 256


def load_gray(name):
    return np.array(Image.open(TEXTURE / name), dtype=np.float32)


def write_size(image, name, size, webp=False):
    small = cv2.resize(image, (size, size), interpolation=cv2.INTER_AREA)
    path = OUT / name
    if webp:
        cv2.imwrite(str(path), (np.clip(small, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
    else:
        cv2.imwrite(str(path), np.clip(small, 0, 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print(name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)

    height = load_gray("Heigh map.tif")
    span = float(height.max() - height.min()) or 1
    height = (height - float(height.min())) / span
    height = cv2.resize(height, (HEIGHT_SIZE, HEIGHT_SIZE), interpolation=cv2.INTER_AREA)
    grid = np.clip(np.rint(height * 65535), 0, 65535).astype("<u2")
    header = np.array([HEIGHT_SIZE, HEIGHT_SIZE], dtype="<u2")
    (OUT / "height.bin").write_bytes(header.tobytes() + grid.tobytes())
    print(f"height.bin {HEIGHT_SIZE}x{HEIGHT_SIZE}")
    del grid

    grade = cv2.resize(height, (HEIGHT_SIZE, HEIGHT_SIZE), interpolation=cv2.INTER_AREA)
    del height

    albedo = cv2.imread(str(TEXTURE / "surface 2_might need to incrase contrast and saturation.tif"), cv2.IMREAD_UNCHANGED)
    albedo = cv2.resize(albedo, (HEIGHT_SIZE, HEIGHT_SIZE), interpolation=cv2.INTER_AREA)
    # The export is a flat dark grey with thin red veins. Stretch that detail
    # onto sunlit stone so the range reads against the sand.
    luminance = albedo.mean(axis=2)
    low, high = np.percentile(luminance, 4), np.percentile(luminance, 96)
    detail = np.clip((luminance - low) / (high - low + 1e-6), 0, 1)
    shade = np.array([0.30, 0.38, 0.46], dtype=np.float32)
    stone = np.array([0.58, 0.74, 0.96], dtype=np.float32)
    color = shade + (stone - shade) * detail[..., None]
    vein = np.clip((albedo[:, :, 2] - albedo[:, :, 1]) * 5, 0, 1)
    color[:, :, 2] = np.clip(color[:, :, 2] + vein * 0.28, 0, 1)
    color *= 0.78 + 0.38 * grade[..., None]
    albedo = np.clip(color, 0, 1)
    cv2.imwrite(str(OUT / "albedo.webp"), (albedo * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
    print("albedo.webp")
    write_size(albedo, "albedo-mid.webp", MID_SIZE, webp=True)
    write_size(albedo, "albedo-far.webp", FAR_SIZE, webp=True)
    del albedo

    normal = cv2.imread(str(TEXTURE / "Normal.tif"), cv2.IMREAD_UNCHANGED)
    normal = cv2.resize(normal, (HEIGHT_SIZE, HEIGHT_SIZE), interpolation=cv2.INTER_AREA)
    normal = np.clip(normal, 0, 1)
    cv2.imwrite(str(OUT / "normal.png"), (normal * 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print("normal.png")
    write_size((normal * 255).astype(np.uint8), "normal-mid.png", MID_SIZE)
    write_size((normal * 255).astype(np.uint8), "normal-far.png", FAR_SIZE)
    del normal

    rough = load_gray("Roughness_Flow_invert and linear work space.tif")
    rough = 1 - np.clip(rough, 0, 1)
    rough = cv2.resize(rough, (HEIGHT_SIZE, HEIGHT_SIZE), interpolation=cv2.INTER_AREA)
    rough_bytes = np.clip(rough * 255, 0, 255).astype(np.uint8)
    cv2.imwrite(str(OUT / "roughness.png"), rough_bytes, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print("roughness.png")
    write_size(rough_bytes, "roughness-mid.png", MID_SIZE)
    write_size(rough_bytes, "roughness-far.png", FAR_SIZE)


if __name__ == "__main__":
    main()
