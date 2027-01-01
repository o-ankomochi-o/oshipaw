"""Prepare the demo cat photos: put each cut-out on a plain drawn background.

The source files are the project author's own cat photos, cut out, 240 x 240, with white as the
transparent colour. They are not in the repository; the prepared files in web/data/photos are.
The background (a wall colour, a floor colour and a soft shadow) is drawn by this script.

Run:  .venv\\Scripts\\python.exe -I src\\make_demo_photos.py <folder with the source PNGs>
Then: .venv\\Scripts\\python.exe -I src\\build_web_assets.py   (scores the prepared files)
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "data" / "photos"

# demo pet id -> source file numbers, and a wall / floor colour chosen to set off the coat
PLAN = {
    "demo-02": (["06", "27"], (150, 186, 196), (203, 178, 150)),        # Mochi, mostly white
    "demo-04": (["05", "10", "17"], (232, 200, 176), (171, 140, 116)),  # Luna, gray and white
    "demo-06": (["04", "07", "43"], (176, 201, 178), (196, 170, 138)),  # Oyen, orange and white
    "demo-07": (["08", "38", "48"], (236, 214, 170), (178, 146, 112)),  # Pandan, black and white
    "demo-09": (["41", "12"], (166, 186, 214), (190, 164, 138)),        # Sesame, cream and brown
    "demo-12": (["21", "20"], (214, 222, 180), (180, 150, 118)),        # Kaya and Roti, tabby
}
HORIZON = 0.60  # the floor starts this far down the picture


def cutout_alpha(rgb: np.ndarray) -> np.ndarray:
    """Transparent = white connected to the picture's edge. White fur inside the cat stays."""
    white = Image.fromarray(((rgb == 255).all(axis=2) * 255).astype(np.uint8))  # the exact key colour
    h, w = rgb.shape[:2]
    padded = Image.new("L", (w + 2, h + 2), 255)
    padded.paste(white, (1, 1))
    ImageDraw.floodfill(padded, (0, 0), 128)
    outside = np.asarray(padded)[1:-1, 1:-1] == 128
    alpha = Image.fromarray((~outside * 255).astype(np.uint8))
    # pull the edge in by a pixel to drop the white fringe, then soften it
    return np.asarray(alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255.0


def background(size: int, wall, floor) -> np.ndarray:
    y = np.linspace(0, 1, size)[:, None, None]
    top = np.array(wall, np.float32) * (1.06 - 0.12 * y / HORIZON)           # wall, a little darker lower down
    low = np.array(floor, np.float32) * (0.92 + 0.14 * (y - HORIZON) / (1 - HORIZON))
    img = np.where(y < HORIZON, top, low) * np.ones((1, size, 1), np.float32)
    x = np.linspace(-1, 1, size)[None, :, None]
    return np.clip(img * (1 - 0.10 * x**2), 0, 255)                           # slight darkening at the sides


def prepare(src: Path, wall, floor) -> Image.Image:
    rgb = np.asarray(Image.open(src).convert("RGB"), np.float32)
    a = cutout_alpha(rgb.astype(np.uint8))
    size = rgb.shape[0]
    bg = background(size, wall, floor)
    ys, xs = np.nonzero(a > 0.5)
    if len(ys):  # soft shadow under the animal
        shadow = Image.new("L", (size, size), 0)
        bottom, left, right = ys.max(), xs.min(), xs.max()
        ImageDraw.Draw(shadow).ellipse([left - 4, bottom - 12, right + 4, min(size - 1, bottom + 8)], fill=90)
        s = np.asarray(shadow.filter(ImageFilter.GaussianBlur(6)), np.float32)[..., None] / 255.0
        bg = bg * (1 - 0.55 * s)
    out = bg * (1 - a[..., None]) + rgb * a[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


def main() -> None:
    src_dir = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    for pet_id, (files, wall, floor) in PLAN.items():
        for n, f in enumerate(files, 1):
            prepare(src_dir / f"{f}.png", wall, floor).save(OUT / f"{pet_id}-{n}.png", optimize=True)
            print(pet_id, n, f)


if __name__ == "__main__":
    main()
