"""Export the photo-appeal model chosen in validation: frozen ImageNet MobileNetV3-Large
embeddings + ridge regression, folded into a single ONNX graph for in-browser use.

Input : float32 RGB in [0, 1], [N, 3, 224, 224] (whole photo squashed to 224x224)
Output: predicted Pawpularity-style score, [N]

Usage (CPU is enough, the backbone is not trained):
    .venv/Scripts/python -I src/export_photo_appeal_onnx.py --data data/raw/extracted/petfinder-pawpularity-score --out models
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    os.environ["PAW_DIR"] = args.data
    os.environ.setdefault("PAW_OUT", "reports/photo_appeal")
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "kaggle_kernels" / "photo_appeal"))
    import photo_appeal as pa  # noqa: E402  (same preprocessing and embedding code as the validated run)
    from sklearn.linear_model import RidgeCV
    from sklearn.preprocessing import StandardScaler
    from torchvision.models import MobileNet_V3_Large_Weights, mobilenet_v3_large

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    df = pd.read_csv(Path(args.data) / "train.csv")
    y = df["Pawpularity"].to_numpy(np.float32)
    with ThreadPoolExecutor(8) as ex:
        loaded = list(ex.map(pa.load_one, [Path(args.data) / "train" / f"{i}.jpg" for i in df["Id"]]))
    imgs = torch.from_numpy(np.stack([a for a, _, _ in loaded]))
    emb = pa.embed(imgs)
    sc = StandardScaler().fit(emb)
    ridge = RidgeCV(np.logspace(1, 5, 9)).fit(sc.transform(emb), y)

    class Frozen(nn.Module):
        def __init__(self):
            super().__init__()
            net = mobilenet_v3_large(weights=MobileNet_V3_Large_Weights.IMAGENET1K_V2)
            self.features, self.pool = net.features, net.avgpool
            self.head = nn.Linear(emb.shape[1], 1)
            w = ridge.coef_ / sc.scale_  # fold the standardisation into the linear layer
            self.head.weight.data = torch.tensor(w, dtype=torch.float32).view(1, -1)
            self.head.bias.data = torch.tensor([ridge.intercept_ - float((w * sc.mean_).sum())], dtype=torch.float32)
            self.register_buffer("mean", pa.MEAN.clone())
            self.register_buffer("std", pa.STD.clone())

        def forward(self, x):
            z = torch.flatten(self.pool(self.features((x - self.mean) / self.std)), 1)
            return self.head(z).squeeze(1).clamp(1.0, 100.0)

    model = Frozen().eval()
    path = out / "photo_appeal.onnx"
    torch.onnx.export(model, torch.rand(1, 3, pa.SIZE, pa.SIZE), str(path), input_names=["image"], output_names=["score"],
                      dynamic_axes={"image": {0: "n"}, "score": {0: "n"}}, opset_version=17, dynamo=False)

    import onnxruntime as ort

    sess = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    idx = np.arange(64)
    x = pa.to_eval_batch(imgs[idx]).cpu()
    got = sess.run(None, {"image": x.numpy()})[0]
    ref = np.clip(ridge.predict(sc.transform(emb[idx])), 1, 100)
    diff = float(np.abs(got - ref).max())

    meta = {
        "model": "photo_appeal.onnx",
        "input": {"name": "image", "layout": "NCHW", "size": pa.SIZE, "range": "RGB 0..1, whole photo squashed (no crop)"},
        "output": {"name": "score", "meaning": "predicted Pawpularity-style score, 1-100; use only to order photos"},
        "backbone": "torchvision MobileNetV3-Large, ImageNet-1k V2 weights (BSD-3-Clause), frozen",
        "head": {"type": "ridge", "alpha": float(ridge.alpha_), "training_rows": int(len(y))},
        "validation": "see reports/photo_appeal/report.md, row '4 ridge: frozen embeddings'",
    }
    (out / "photo_appeal_meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    print(f"alpha={ridge.alpha_:.0f} onnx_mb={path.stat().st_size / 1e6:.1f} max_abs_diff_vs_sklearn={diff:.4f} (score scale 1-100)")


if __name__ == "__main__":
    main()
