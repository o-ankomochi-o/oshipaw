"""Build the static assets the web demo needs. Nothing here copies competition rows or photos.

Writes into web/:
    models/            ONNX models + metadata (copied from models/)
    vendor/ort/        onnxruntime-web runtime files (copied from node_modules, MIT licence)
    data/labels.json   form options: common breeds, colours, Malaysian states
    data/seed.json     SYNTHETIC demo pets (hand-written fields) scored by the real wait-time model
    dev/cases.json     synthetic records + expected outputs for the Python-vs-browser parity page

Usage:
    .venv/Scripts/python -I src/build_web_assets.py
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
from wait_time_m1 import add_freq, base_numeric  # noqa: E402

WEB = ROOT / "web"
SEED = 42

DOG_BREEDS = [(307, "Mixed Breed"), (141, "Labrador Retriever"), (205, "Shih Tzu"), (179, "Poodle"), (218, "Terrier"),
              (109, "Golden Retriever"), (103, "German Shepherd Dog"), (20, "Beagle"), (213, "Spitz"), (189, "Rottweiler"),
              (195, "Schnauzer"), (152, "Miniature Pinscher"), (128, "Jack Russell Terrier"), (78, "Doberman Pinscher"),
              (69, "Cocker Spaniel"), (76, "Dalmatian"), (119, "Husky"), (60, "Chihuahua"), (75, "Dachshund"), (39, "Border Collie")]
CAT_BREEDS = [(266, "Domestic Short Hair"), (265, "Domestic Medium Hair"), (264, "Domestic Long Hair"), (299, "Tabby"),
              (292, "Siamese"), (285, "Persian"), (254, "Calico"), (243, "American Shorthair"), (283, "Oriental Short Hair"),
              (247, "Bengal"), (306, "Tuxedo"), (303, "Tortoiseshell"), (276, "Maine Coon"), (251, "British Shorthair"),
              (289, "Russian Blue"), (288, "Ragdoll"), (307, "Mixed Breed")]
COLORS = [(1, "Black"), (2, "Brown"), (3, "Golden"), (4, "Yellow"), (5, "Cream"), (6, "Gray"), (7, "White")]
STATES = [(41326, "Selangor"), (41401, "Kuala Lumpur"), (41336, "Johor"), (41325, "Kedah"), (41367, "Kelantan"),
          (41415, "Labuan"), (41324, "Melaka"), (41332, "Negeri Sembilan"), (41335, "Pahang"), (41330, "Perak"),
          (41380, "Perlis"), (41327, "Pulau Pinang"), (41345, "Sabah"), (41342, "Sarawak"), (41361, "Terengganu")]

# Hand-written synthetic demo pets. Not real animals, not taken from any listing.
# fields: Type 1 dog / 2 cat; Gender 1 male / 2 female; yes=1 no=2 unsure=3; Health 1 healthy / 2 minor injury
SEED_PETS = [
    dict(Name="Biscuit", Type=1, Age=30, Breed1=307, Gender=1, Color1=2, Color2=7, MaturitySize=2, FurLength=1, Vaccinated=1, Dewormed=1, Sterilized=1, Health=1, Fee=0, State=41326),
    dict(Name="Mochi", Type=2, Age=2, Breed1=266, Gender=2, Color1=7, Color2=0, MaturitySize=1, FurLength=1, Vaccinated=2, Dewormed=1, Sterilized=2, Health=1, Fee=0, State=41401),
    dict(Name="Kopi", Type=1, Age=60, Breed1=307, Gender=1, Color1=1, Color2=2, MaturitySize=3, FurLength=1, Vaccinated=1, Dewormed=1, Sterilized=1, Health=2, Fee=0, State=41330),
    dict(Name="Luna", Type=2, Age=14, Breed1=265, Gender=2, Color1=6, Color2=7, MaturitySize=2, FurLength=2, Vaccinated=1, Dewormed=1, Sterilized=1, Health=1, Fee=0, State=41326),
    dict(Name="Teh", Type=1, Age=3, Breed1=307, Gender=2, Color1=3, Color2=0, MaturitySize=2, FurLength=1, Vaccinated=1, Dewormed=1, Sterilized=2, Health=1, Fee=0, State=41336),
    dict(Name="Oyen", Type=2, Age=8, Breed1=299, Gender=1, Color1=3, Color2=7, MaturitySize=2, FurLength=1, Vaccinated=1, Dewormed=1, Sterilized=2, Health=1, Fee=0, State=41327),
    dict(Name="Pandan", Type=2, Age=36, Breed1=266, Gender=2, Color1=1, Color2=7, MaturitySize=2, FurLength=1, Vaccinated=1, Dewormed=1, Sterilized=1, Health=1, Fee=0, State=41401),
    dict(Name="Rusty", Type=1, Age=96, Breed1=218, Gender=1, Color1=2, Color2=0, MaturitySize=1, FurLength=2, Vaccinated=1, Dewormed=1, Sterilized=1, Health=1, Fee=50, State=41326),
    dict(Name="Sesame", Type=2, Age=4, Breed1=292, Gender=1, Color1=5, Color2=2, MaturitySize=2, FurLength=1, Vaccinated=1, Dewormed=1, Sterilized=2, Health=1, Fee=80, State=41326),
    dict(Name="Milo", Type=1, Age=2, Breed1=141, Gender=1, Color1=4, Color2=0, MaturitySize=3, FurLength=1, Vaccinated=2, Dewormed=1, Sterilized=2, Health=1, Fee=150, State=41401),
    dict(Name="Nala", Type=1, Age=18, Breed1=307, Gender=2, Color1=1, Color2=0, MaturitySize=2, FurLength=1, Vaccinated=1, Dewormed=1, Sterilized=1, Health=1, Fee=0, State=41332),
    dict(Name="Kaya and Roti", Type=2, Age=5, Breed1=266, Gender=3, Color1=2, Color2=7, MaturitySize=1, FurLength=1, Vaccinated=3, Dewormed=3, Sterilized=2, Health=1, Fee=0, State=41335, Quantity=2),
]
DEFAULTS = dict(Breed2=0, Color2=0, Color3=0, Quantity=1, VideoAmt=0, PhotoAmt=1)

# Photos for the demo cats: the project author's own photos of other cats (web/data/photos),
# used with the author's permission. They are NOT the animals described by the synthetic
# profiles and are not from the competition data or from PetFinder.my. Number of files per pet.
SEED_PHOTOS = {"Mochi": 2, "Luna": 3, "Oyen": 3, "Pandan": 3, "Sesame": 2, "Kaya and Roti": 2}


def photo_tensor(path: Path) -> np.ndarray:
    """Whole photo squashed to 224x224, RGB 0..1, channel-first: the same input the browser builds."""
    from PIL import Image
    im = Image.open(path).convert("RGB").resize((224, 224), Image.BILINEAR)
    return (np.asarray(im, np.float32) / 255.0).transpose(2, 0, 1)[None]


def random_records(n: int, rng: np.random.Generator) -> list[dict]:
    breeds = [b for b, _ in DOG_BREEDS + CAT_BREEDS] + [0, 9999]
    recs = []
    for _ in range(n):
        recs.append(dict(
            Name=str(rng.choice(["Bobby", "", "No Name", "no name yet", "  ", "Ah Meow"])),
            Type=int(rng.integers(1, 3)), Age=int(rng.choice([0, 1, 2, 3, 6, 12, 24, 60, 120, 255])),
            Breed1=int(rng.choice(breeds)), Breed2=int(rng.choice([0, 0, 307, 266, 141])),
            Gender=int(rng.integers(1, 4)), Color1=int(rng.integers(1, 8)), Color2=int(rng.integers(0, 8)), Color3=int(rng.integers(0, 8)),
            MaturitySize=int(rng.integers(0, 5)), FurLength=int(rng.integers(0, 4)),
            Vaccinated=int(rng.integers(1, 4)), Dewormed=int(rng.integers(1, 4)), Sterilized=int(rng.integers(1, 4)),
            Health=int(rng.integers(1, 4)), Quantity=int(rng.choice([1, 1, 2, 5, 20])), Fee=int(rng.choice([0, 0, 50, 300, 3000])),
            State=int(rng.choice([s for s, _ in STATES] + [0])), VideoAmt=0, PhotoAmt=int(rng.integers(0, 11)),
        ))
    return recs


def main() -> None:
    meta = json.loads((ROOT / "models" / "wait_time_meta.json").read_text(encoding="utf-8"))
    maps = {c: {int(k): v for k, v in m.items()} for c, m in meta["freq_maps"].items()}

    # 1) models + runtime
    (WEB / "models").mkdir(parents=True, exist_ok=True)
    for f in ["wait_time.onnx", "wait_time_meta.json", "photo_appeal.onnx", "photo_appeal_meta.json"]:
        shutil.copy2(ROOT / "models" / f, WEB / "models" / f)
    (WEB / "vendor" / "ort").mkdir(parents=True, exist_ok=True)
    dist = WEB / "node_modules" / "onnxruntime-web" / "dist"
    for f in ["ort.wasm.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]:
        shutil.copy2(dist / f, WEB / "vendor" / "ort" / f)
    ver = json.loads((dist.parent / "package.json").read_text(encoding="utf-8"))["version"]
    (WEB / "vendor" / "ort" / "NOTICE.txt").write_text(
        f"onnxruntime-web {ver}, copied unmodified from the npm package.\n"
        "Copyright (c) Microsoft Corporation. MIT License. https://github.com/microsoft/onnxruntime\n", encoding="utf-8")

    # 2) labels
    labels = {
        "breeds": {"1": [{"id": i, "name": n} for i, n in DOG_BREEDS], "2": [{"id": i, "name": n} for i, n in CAT_BREEDS]},
        "colors": [{"id": i, "name": n} for i, n in COLORS],
        "states": [{"id": i, "name": n} for i, n in STATES],
    }
    (WEB / "data").mkdir(exist_ok=True)
    (WEB / "data" / "labels.json").write_text(json.dumps(labels, indent=1), encoding="utf-8")

    # 3) score synthetic records with the exported model
    sess = ort.InferenceSession(str(ROOT / "models" / "wait_time.onnx"), providers=["CPUExecutionProvider"])

    def score(recs: list[dict]):
        df = pd.DataFrame(recs)
        X = base_numeric(df)
        add_freq(X, df, maps)
        assert list(X.columns) == meta["features"], "feature order drifted from the exported model"
        Xf = X.to_numpy(np.float32)
        return Xf, sess.run(["probabilities"], {"input": Xf})[0]

    rng = np.random.default_rng(SEED)
    seeds = [{**DEFAULTS, **p, **({"PhotoAmt": SEED_PHOTOS[p["Name"]]} if p["Name"] in SEED_PHOTOS else {})} for p in SEED_PETS]
    psess0 = ort.InferenceSession(str(ROOT / "models" / "photo_appeal.onnx"), providers=["CPUExecutionProvider"])
    _, proba = score(seeds)
    for i, (p, pr) in enumerate(zip(seeds, proba)):
        p["id"] = f"demo-{i + 1:02d}"
        p["proba"] = [float(v) for v in pr]
        # Synthetic stand-in for the photo-appeal score, for demo pets shown as drawn illustrations.
        p["photoScore"] = float(np.round(rng.uniform(28, 55), 1))
        if p["Name"] in SEED_PHOTOS:
            # Real scores from the shipped photo model. The browser resizes slightly differently,
            # so a score recomputed there can differ by up to about one point (checked: same cover for every demo cat).
            files = [f"data/photos/{p['id']}-{n}.png" for n in range(1, SEED_PHOTOS[p["Name"]] + 1)]
            scores = [float(psess0.run(None, {"image": photo_tensor(WEB / f)})[0][0]) for f in files]
            p["photos"] = [{"file": f, "score": round(sc, 2)} for f, sc in zip(files, scores)]
            p["coverIndex"] = int(np.argmax(scores))
            p["photoScore"] = round(max(scores), 2)
    (WEB / "data" / "seed.json").write_text(json.dumps({
        "note": "SYNTHETIC demo profiles written by hand for this project. Wait-time probabilities come from the real model applied to these synthetic fields. Pets with a photos list use the author's own photos of other cats (not the animals described), scored by the real photo model; for the others photoScore is a random placeholder because they use illustrations.",
        "pets": seeds}, indent=1), encoding="utf-8")

    # 4) parity cases
    recs = random_records(200, rng) + [{k: v for k, v in s.items() if k not in ("id", "proba", "photoScore", "photos", "coverIndex")} for s in seeds]
    Xf, proba = score(recs)
    psess = ort.InferenceSession(str(ROOT / "models" / "photo_appeal.onnx"), providers=["CPUExecutionProvider"])
    c, i, j = np.meshgrid(np.arange(3), np.arange(224), np.arange(224), indexing="ij")
    img = (((i * 7 + j * 13 + c * 29) % 256) / 255.0).astype(np.float32)[None]
    photo_expected = float(psess.run(None, {"image": img})[0][0])
    (WEB / "dev").mkdir(exist_ok=True)
    (WEB / "dev" / "cases.json").write_text(json.dumps({
        "note": "Synthetic records (random field combinations), not competition rows.",
        "records": recs, "features": Xf.tolist(), "proba": proba.astype(float).tolist(),
        "photo": {"formula": "x[c][i][j] = ((i*7 + j*13 + c*29) % 256) / 255", "expected": photo_expected},
    }), encoding="utf-8")

    es = proba[-len(seeds):] @ np.arange(5)
    print("seed expected speeds:", np.round(es, 2).tolist())
    print("photo parity expected:", round(photo_expected, 4))
    print("web assets:", sum(f.stat().st_size for f in (WEB / "models").iterdir()) // 1024, "KB models,",
          sum(f.stat().st_size for f in (WEB / "vendor" / "ort").iterdir()) // 1024, "KB runtime")


if __name__ == "__main__":
    main()
