"""How well does the photo model's `animal` output separate pictures with a dog or cat from pictures without?

Pictures with an animal: a sample of the Pawpularity photos (only counts are reported), and the
demo cat photos. Pictures without: charts and screenshots from this repository and drawn test
images. Also: the demo photos pushed part-way out of the frame, which is what a clip frame looks
like when the animal is leaving the picture.

Run:  .venv\\Scripts\\python.exe -I src\\check_animal_head.py
Out:  reports/photo_appeal/animal_check.{md,json}
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "reports" / "photo_appeal"
THRESHOLDS = [0.1, 0.15, 0.2, 0.3, 0.5]  # 0.15 is the value the demo uses (ANIMAL_MIN)


def tensor(im: Image.Image) -> np.ndarray:
    return (np.asarray(im.convert("RGB").resize((224, 224), Image.BILINEAR), np.float32) / 255.0).transpose(2, 0, 1)


def shifted(im: Image.Image, share: float) -> Image.Image:
    """The picture moved sideways so that `share` of it is outside the frame; the gap is the wall colour."""
    im = im.convert("RGB")
    w, h = im.size
    out = Image.new("RGB", (w, h), im.getpixel((2, 2)))
    out.paste(im, (int(w * share), 0))
    return out


def drawn() -> dict[str, Image.Image]:
    rng = np.random.default_rng(0)
    out = {"flat grey": Image.new("RGB", (320, 240), (128, 128, 128)), "flat white": Image.new("RGB", (320, 240), (255, 255, 255))}
    out["noise"] = Image.fromarray(rng.integers(0, 256, (240, 320, 3), dtype=np.uint8))
    y, x = np.mgrid[0:240, 0:320]
    out["gradient"] = Image.fromarray(np.stack([x * 255 // 320, y * 255 // 240, 128 + 0 * x], 2).astype(np.uint8))
    out["checkerboard"] = Image.fromarray(((((x // 20) + (y // 20)) % 2) * 255).astype(np.uint8)).convert("RGB")
    doc = Image.new("RGB", (320, 420), (250, 250, 245))
    d = ImageDraw.Draw(doc)
    for i in range(22):
        d.line([(24, 30 + i * 17), (296 - (i * 37) % 90, 30 + i * 17)], fill=(40, 40, 40), width=3)
    out["text-like document"] = doc
    land = Image.new("RGB", (320, 240), (120, 170, 230))
    d = ImageDraw.Draw(land)
    d.polygon([(0, 240), (0, 150), (90, 90), (170, 150), (240, 80), (320, 140), (320, 240)], fill=(70, 120, 70))
    d.ellipse([240, 20, 280, 60], fill=(255, 240, 160))
    out["drawn landscape"] = land
    room = Image.new("RGB", (320, 240), (214, 200, 180))
    ImageDraw.Draw(room).rectangle([0, 150, 320, 240], fill=(170, 140, 110))
    out["empty wall and floor"] = room
    return out


def main() -> None:
    sess = ort.InferenceSession(str(ROOT / "models" / "photo_appeal.onnx"), providers=["CPUExecutionProvider"])

    def animal(ims: list[Image.Image]) -> np.ndarray:
        res = []
        for i in range(0, len(ims), 32):
            res.append(sess.run(["animal"], {"image": np.stack([tensor(im) for im in ims[i:i + 32]])})[0])
        return np.concatenate(res).sum(1)  # dog + cat

    groups: dict[str, np.ndarray] = {}
    paw = ROOT / "data" / "raw" / "extracted" / "petfinder-pawpularity-score" / "train"
    files = sorted(paw.glob("*.jpg"))
    if files:
        pick = np.random.default_rng(0).choice(len(files), 1000, replace=False)
        groups["Pawpularity photos (random 1,000)"] = animal([Image.open(files[i]) for i in pick])
    demo = [Image.open(p) for p in sorted((ROOT / "web" / "data" / "photos").glob("*.png"))]
    groups["Demo cat photos (15)"] = animal(demo)
    for share in (0.5, 0.7, 0.85):
        groups[f"Demo cat photos, {int(share * 100)}% pushed out of frame (15)"] = animal([shifted(im, share) for im in demo])
    repo = [*sorted((ROOT / "reports").rglob("*.png")), *sorted((ROOT / "docs" / "media").glob("0*.png"))]
    charts = [p for p in repo if "reports" in p.parts]
    shots = [p for p in repo if "media" in p.parts]
    groups[f"Charts from this repository ({len(charts)})"] = animal([Image.open(p) for p in charts])
    groups[f"Screenshots of the demo with drawn pets ({len(shots)})"] = animal([Image.open(p) for p in shots])
    d = drawn()
    drawn_scores = animal(list(d.values()))
    groups[f"Drawn test images ({len(d)})"] = drawn_scores

    # "In view" rule used when picking frames from a clip (web/js/clip.js): the smallest of the
    # whole picture, its middle 60% across and its middle 60% up and down must reach 0.15.
    def middle(im, fw, fh):
        w, h = im.size
        cw, ch = int(w * fw), int(h * fh)
        return im.crop(((w - cw) // 2, (h - ch) // 2, (w - cw) // 2 + cw, (h - ch) // 2 + ch))

    def in_view(ims):
        a = np.minimum.reduce([animal(ims), animal([middle(im, 0.6, 1) for im in ims]), animal([middle(im, 1, 0.6) for im in ims])])
        return a >= 0.15

    def frame(im, visible, axis):
        """The photo on a 4:3 grey frame, with only `visible` of it inside, leaving by the right or the bottom."""
        src = im.convert("RGB").resize((360, 360))
        c = Image.new("RGB", (480, 360), (221, 221, 221))
        if visible >= 1: c.paste(src, (60, 0))
        elif axis == "x": c.paste(src, (480 - int(360 * visible), 0))
        else: c.paste(src, (60, 360 - int(360 * visible)))
        return c

    view_rows = ["| Share of the animal inside the frame | Leaving sideways: kept | Leaving downwards: kept |", "|---|---|---|"]
    view = {}
    for vis in (1.0, 0.83, 0.67, 0.5, 0.33, 0.17):
        kx = int(in_view([frame(im, vis, "x") for im in demo]).sum())
        ky = int(in_view([frame(im, vis, "y") for im in demo]).sum())
        view[str(vis)] = {"sideways_kept": kx, "downwards_kept": ky, "n": len(demo)}
        view_rows.append(f"| {vis:.0%} | {kx} of {len(demo)} | {ky} of {len(demo)} |")
    real_kept = float(in_view([Image.open(files[i]) for i in pick[:300]]).mean()) if files else float("nan")

    rows = ["| Pictures | Median | Lowest | Highest | " + " | ".join(f"At or above {t}" for t in THRESHOLDS) + " |", "|---|---|---|---|" + "---|" * len(THRESHOLDS)]
    summary = {}
    for name, s in groups.items():
        summary[name] = {"n": int(len(s)), "median": float(np.median(s)), "min": float(s.min()), "max": float(s.max()), **{f"ge_{t}": float((s >= t).mean()) for t in THRESHOLDS}}
        rows.append(f"| {name} | {np.median(s):.2f} | {s.min():.2f} | {s.max():.2f} | " + " | ".join(f"{(s >= t).mean():.0%}" for t in THRESHOLDS) + " |")
    md = ["# Is a dog or cat in the picture? A check of the `animal` output", "",
          "Produced by `src/check_animal_head.py`. The output is the ImageNet classifier's probability on its 118 dog and 5 domestic cat classes, from the same backbone that scores photos (`src/add_animal_head.py`). It was not trained on competition data.", "",
          *rows, "",
          "Drawn test images one by one: " + ", ".join(f"{k} {v:.2f}" for k, v in zip(d, drawn_scores)) + ".", "",
          "## Is the animal in view, or only at the edge?", "",
          "When frames are picked from a clip, a frame is kept only if a dog or cat is recognised in the whole frame, in its middle 60% across and in its middle 60% up and down (each at least 0.15). The 15 demo photos were placed on a 4:3 frame and pushed out of it step by step.", "",
          *view_rows, "",
          f"Of 300 real pet photos, {real_kept:.0%} pass this rule. It is used for clip frames only; an uploaded photo is not refused for being off-centre.", "",
          "## Reading it", "",
          "- The value is a share of probability, not a calibrated chance that an animal is present.",
          "- The pictures without an animal here are few and artificial. There are no real photos of rooms, people, food or other animals in this check, because the project has none it may use.",
          "- A cut-out cat on a plain background is an easy case; real clips have clutter.", ""]
    (OUT / "animal_check.md").write_text("\n".join(md), encoding="utf-8")
    (OUT / "animal_check.json").write_text(json.dumps({"groups": summary, "in_view": view, "in_view_real_photos_kept": real_kept}, indent=1), encoding="utf-8")
    print("\n".join(md))


if __name__ == "__main__":
    main()
