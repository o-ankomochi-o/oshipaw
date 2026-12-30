"""Photo-appeal model (cover-photo ranking) on PetFinder.my Pawpularity data.

Compares, on the same duplicate-aware folds:
  1. mean prediction (no information)
  2. ridge on the 12 hand-labelled composition flags
  3. LightGBM on flags + simple image statistics
  4. ridge on frozen ImageNet MobileNetV3-Large embeddings
  5. fine-tuned MobileNetV3-Large (optional, needs a GPU: PAW_FINETUNE=0 skips it)

Model 4 is the one the demo ships (exported by src/export_photo_appeal_onnx.py): it ranked better than
the fine-tuned network in validation and is cheaper to train.

The model is used to ORDER a pet's photos, so ranking metrics come first; RMSE is for reference.

Runs on Kaggle (GPU) or locally. Set SMOKE=1 for a tiny CPU smoke test.
"""
from __future__ import annotations

import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from scipy.stats import spearmanr
from sklearn.linear_model import RidgeCV
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.preprocessing import StandardScaler
from torchvision.models import MobileNet_V3_Large_Weights, mobilenet_v3_large

SMOKE = os.environ.get("SMOKE") == "1"
FINETUNE = os.environ.get("PAW_FINETUNE", "1") == "1"
EXPORT = os.environ.get("PAW_EXPORT", "1") == "1"   # export the fine-tuned network (kept for reference only)
DEPLOYED = "4 ridge: frozen embeddings"
SEED = 42
N_SPLITS = 2 if SMOKE else 5
EPOCHS = 1 if SMOKE else 6
BATCH = 16 if SMOKE else 64
CACHE = 256
SIZE = 224
def find_data() -> Path:
    """Locate the Pawpularity folder; the mount point under /kaggle/input differs between Kaggle images."""
    hits = [Path(r) for r, dirs, files in os.walk("/kaggle/input") if "train.csv" in files and "petfinder-pawpularity-score" in r and "train" in dirs]
    if hits:
        return hits[0]
    return Path(os.environ.get("PAW_DIR", "data/raw/extracted/petfinder-pawpularity-score"))


DATA = find_data()
print("data dir:", DATA, flush=True)
OUT = Path("/kaggle/working") if Path("/kaggle/working").exists() else Path(os.environ.get("PAW_OUT", "reports/photo_appeal"))
OUT.mkdir(parents=True, exist_ok=True)
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
FLAGS = ["Subject Focus", "Eyes", "Face", "Near", "Action", "Accessory", "Group", "Collage", "Human", "Occlusion", "Info", "Blur"]
MEAN = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
STD = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)


# ---------- data ----------

def load_one(path: Path):
    with Image.open(path) as im:
        w, h = im.size
        im.draft("RGB", (CACHE * 2, CACHE * 2))
        arr = np.asarray(im.convert("RGB").resize((CACHE, CACHE), Image.BILINEAR), dtype=np.uint8)
    return arr, w, h


def dhash(arr: np.ndarray) -> int:
    g = np.asarray(Image.fromarray(arr).convert("L").resize((9, 8), Image.BILINEAR), dtype=np.int16)
    bits = (g[:, 1:] > g[:, :-1]).flatten()
    return int("".join("1" if b else "0" for b in bits), 2)


def image_stats(arr: np.ndarray, w: int, h: int) -> dict:
    a = arr.astype(np.float32)
    gray = a.mean(2)
    lap = gray[1:-1, 1:-1] * 4 - gray[:-2, 1:-1] - gray[2:, 1:-1] - gray[1:-1, :-2] - gray[1:-1, 2:]
    rg, yb = a[..., 0] - a[..., 1], 0.5 * (a[..., 0] + a[..., 1]) - a[..., 2]
    return {
        "width": w, "height": h, "aspect": w / h, "megapixels": w * h / 1e6,
        "brightness": gray.mean(), "contrast": gray.std(), "sharpness": lap.var(),
        "colorfulness": np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean()),
    }


# ---------- metrics ----------

def metrics(y: np.ndarray, pred: np.ndarray, rng: np.random.Generator) -> dict:
    i, j = rng.integers(0, len(y), 200_000), rng.integers(0, len(y), 200_000)
    dy, dp = y[i] - y[j], pred[i] - pred[j]
    ok = dy != 0
    big = np.abs(dy) >= 20
    correct = np.sign(dy) == np.sign(dp)
    k = max(1, len(y) // 5)
    top_true, top_pred = set(np.argsort(-y)[:k]), set(np.argsort(-pred)[:k])
    const = float(np.ptp(pred)) < 1e-6  # a constant prediction carries no ranking: report chance level
    sp = 0.0 if const else spearmanr(pred, y).statistic
    return {
        "spearman": float(sp),
        "pair_acc": 0.5 if const else float(correct[ok].mean()),
        "pair_acc(gap>=20)": 0.5 if const else float(correct[big].mean()),
        "top20_overlap": 0.2 if const else len(top_true & top_pred) / k,
        "rmse": float(np.sqrt(np.mean((y - pred) ** 2))),
    }


def md_table(d: pd.DataFrame, fmt="{:.3f}") -> str:
    d = d.copy()
    for c in d.columns:
        if pd.api.types.is_float_dtype(d[c]):
            d[c] = d[c].map(lambda v: "" if pd.isna(v) else fmt.format(v))
    rows = ["| " + " | ".join(map(str, d.columns)) + " |", "|" + "|".join(["---"] * len(d.columns)) + "|"]
    rows += ["| " + " | ".join(map(str, r)) + " |" for r in d.itertuples(index=False)]
    return "\n".join(rows)


# ---------- model ----------

class PhotoAppeal(nn.Module):
    """Input: float32 RGB in [0, 1], shape [N, 3, 224, 224]. Output: score in [0, 100], shape [N]."""

    def __init__(self, pretrained: bool = True):
        super().__init__()
        net = mobilenet_v3_large(weights=MobileNet_V3_Large_Weights.IMAGENET1K_V2 if pretrained else None)
        net.classifier[3] = nn.Linear(net.classifier[3].in_features, 1)
        self.net = net
        self.register_buffer("mean", MEAN.clone())
        self.register_buffer("std", STD.clone())

    def logits(self, x):
        return self.net((x - self.mean) / self.std).squeeze(1)

    def forward(self, x):
        return torch.sigmoid(self.logits(x)) * 100.0


def to_eval_batch(u8: torch.Tensor) -> torch.Tensor:
    x = u8.to(DEVICE).permute(0, 3, 1, 2).float() / 255.0
    return F.interpolate(x, size=(SIZE, SIZE), mode="bilinear", antialias=True, align_corners=False)


def to_train_batch(u8: torch.Tensor, gen: torch.Generator) -> torch.Tensor:
    x = u8.to(DEVICE).permute(0, 3, 1, 2).float() / 255.0
    # random crop covering 77-100% of the area, then resize; random horizontal flip
    s = int(torch.randint(SIZE, CACHE + 1, (1,), generator=gen))
    ox, oy = (int(torch.randint(0, CACHE - s + 1, (1,), generator=gen)) for _ in range(2))
    x = F.interpolate(x[:, :, oy:oy + s, ox:ox + s], size=(SIZE, SIZE), mode="bilinear", antialias=True, align_corners=False)
    flip = torch.rand(x.shape[0], generator=gen) < 0.5
    x[flip] = x[flip].flip(3)
    return x


@torch.no_grad()
def predict(model, imgs: torch.Tensor, idx: np.ndarray) -> np.ndarray:
    model.eval()
    out = []
    for s in range(0, len(idx), BATCH * 2):
        b = torch.from_numpy(idx[s:s + BATCH * 2])
        with torch.autocast(DEVICE, enabled=DEVICE == "cuda"):
            out.append(model(to_eval_batch(imgs[b])).float().cpu().numpy())
    return np.concatenate(out)


def train_model(imgs: torch.Tensor, y: np.ndarray, tr: np.ndarray, seed: int) -> PhotoAppeal:
    torch.manual_seed(seed)
    gen = torch.Generator().manual_seed(seed)
    model = PhotoAppeal().to(DEVICE)
    head = list(model.net.classifier.parameters())
    opt = torch.optim.AdamW(
        [{"params": model.net.features.parameters(), "lr": 2e-4}, {"params": head, "lr": 1e-3}], weight_decay=1e-2
    )
    steps = EPOCHS * ((len(tr) + BATCH - 1) // BATCH)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=[2e-4, 1e-3], total_steps=steps, pct_start=0.15)
    scaler = torch.amp.GradScaler(enabled=DEVICE == "cuda")
    yt = torch.from_numpy(y / 100.0).float()
    for _ in range(EPOCHS):
        model.train()
        perm = torch.from_numpy(tr)[torch.randperm(len(tr), generator=gen)]
        for s in range(0, len(perm), BATCH):
            b = perm[s:s + BATCH]
            if len(b) < 2:
                continue
            with torch.autocast(DEVICE, enabled=DEVICE == "cuda"):
                loss = F.binary_cross_entropy_with_logits(model.logits(to_train_batch(imgs[b], gen)), yt[b].to(DEVICE))
            opt.zero_grad(set_to_none=True)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            sched.step()
    return model


@torch.no_grad()
def embed(imgs: torch.Tensor) -> np.ndarray:
    net = mobilenet_v3_large(weights=MobileNet_V3_Large_Weights.IMAGENET1K_V2).to(DEVICE).eval()
    out = []
    for s in range(0, len(imgs), BATCH * 2):
        x = (to_eval_batch(imgs[s:s + BATCH * 2]) - MEAN.to(DEVICE)) / STD.to(DEVICE)
        out.append(torch.flatten(net.avgpool(net.features(x)), 1).cpu().numpy())
    return np.concatenate(out)


def main() -> None:
    t0 = time.time()
    df = pd.read_csv(DATA / "train.csv")
    if SMOKE:
        df = df.sample(240, random_state=SEED).reset_index(drop=True)
    y = df["Pawpularity"].to_numpy(np.float32)
    paths = [DATA / "train" / f"{i}.jpg" for i in df["Id"]]
    with ThreadPoolExecutor(8) as ex:
        loaded = list(ex.map(load_one, paths))
    imgs = torch.from_numpy(np.stack([a for a, _, _ in loaded]))
    stats = pd.DataFrame([image_stats(a, w, h) for a, w, h in loaded])
    hashes = np.array([dhash(a) for a, _, _ in loaded], dtype=object)
    groups = pd.factorize(hashes)[0]
    n_dup = int(len(groups) - len(np.unique(groups)))
    print(f"loaded {len(df)} images in {time.time() - t0:.0f}s, device={DEVICE}, exact-dHash duplicates={n_dup}", flush=True)

    bins = pd.qcut(y, 10, labels=False, duplicates="drop")
    folds = list(StratifiedGroupKFold(N_SPLITS, shuffle=True, random_state=SEED).split(df, bins, groups))
    fold_id = np.full(len(y), -1)
    for f, (_, va) in enumerate(folds):
        fold_id[va] = f

    emb = embed(imgs)
    print(f"embeddings {emb.shape} at {time.time() - t0:.0f}s", flush=True)

    import lightgbm as lgb

    Xflags = df[FLAGS].to_numpy(np.float32)
    Xstat = np.hstack([Xflags, stats.to_numpy(np.float32)])
    names = ["1 mean", "2 ridge: flags", "3 LightGBM: flags + image stats", DEPLOYED] + (["5 fine-tuned MobileNetV3-L"] if FINETUNE else [])
    oof = {k: np.zeros(len(y), np.float32) for k in names}
    alphas = np.logspace(-1, 4, 12)
    for f, (tr, va) in enumerate(folds):
        oof["1 mean"][va] = y[tr].mean()
        oof["2 ridge: flags"][va] = RidgeCV(alphas).fit(Xflags[tr], y[tr]).predict(Xflags[va])
        g = lgb.LGBMRegressor(n_estimators=300, learning_rate=0.02, num_leaves=15, min_child_samples=40, subsample=0.8, subsample_freq=1, colsample_bytree=0.8, random_state=SEED, verbose=-1)
        oof["3 LightGBM: flags + image stats"][va] = g.fit(Xstat[tr], y[tr]).predict(Xstat[va])
        sc = StandardScaler().fit(emb[tr])
        oof["4 ridge: frozen embeddings"][va] = RidgeCV(np.logspace(1, 5, 9)).fit(sc.transform(emb[tr]), y[tr]).predict(sc.transform(emb[va]))
        if FINETUNE:
            model = train_model(imgs, y, tr, SEED + f)
            oof["5 fine-tuned MobileNetV3-L"][va] = predict(model, imgs, va)
            del model
        print(f"fold {f} done at {time.time() - t0:.0f}s", flush=True)

    rng = np.random.default_rng(SEED)
    rows, raw = [], {}
    for name, p in oof.items():
        fm = pd.DataFrame([metrics(y[fold_id == f], p[fold_id == f], rng) for f in range(N_SPLITS)])
        rows.append({"model": name, **{c: f"{fm[c].mean():.3f} ± {fm[c].std(ddof=1):.3f}" for c in fm.columns}})
        raw[name] = {c: {"mean": float(fm[c].mean()), "std": float(fm[c].std(ddof=1))} for c in fm.columns}
    summary = pd.DataFrame(rows)

    # ---------- error analysis for the deployed model ----------
    p = oof[DEPLOYED]
    seg = []
    for fl in FLAGS:
        for v in (0, 1):
            m = df[fl].to_numpy() == v
            if m.sum() >= 30:
                seg.append({"flag": fl, "value": v, "n": int(m.sum()), "mean_actual": y[m].mean(), "mean_pred": p[m].mean(),
                            "spearman_within": spearmanr(p[m], y[m]).statistic})
    seg = pd.DataFrame(seg)
    ybin = pd.cut(y, [0, 20, 30, 40, 60, 99, 100], labels=["1-20", "21-30", "31-40", "41-60", "61-99", "100"])
    by_actual = pd.DataFrame({"actual_range": ybin, "y": y, "p": p}).groupby("actual_range", observed=True).agg(
        n=("y", "size"), mean_actual=("y", "mean"), mean_pred=("p", "mean"), pred_std=("p", "std")).reset_index()
    pdec = pd.qcut(p, 10, labels=False, duplicates="drop")
    by_pred = pd.DataFrame({"pred_decile": pdec, "y": y, "p": p}).groupby("pred_decile").agg(
        n=("y", "size"), mean_pred=("p", "mean"), mean_actual=("y", "mean"), share_actual_100=("y", lambda s: (s == 100).mean())).reset_index()

    # ---------- final model on all rows, ONNX export ----------
    onnx_note = "not exported in this run"
    try:
        if not (FINETUNE and EXPORT):
            raise RuntimeError("skipped")
        final = train_model(imgs, y, np.arange(len(y)), SEED + 100)
        final.eval()
        cpu = final.to("cpu").float()
        dummy = torch.rand(1, 3, SIZE, SIZE)
        torch.onnx.export(cpu, dummy, str(OUT / "photo_appeal.onnx"), input_names=["image"], output_names=["score"],
                          dynamic_axes={"image": {0: "n"}, "score": {0: "n"}}, opset_version=17, dynamo=False)
        import onnxruntime as ort

        sess = ort.InferenceSession(str(OUT / "photo_appeal.onnx"), providers=["CPUExecutionProvider"])
        x = (imgs[:8].permute(0, 3, 1, 2).float() / 255.0)
        x = F.interpolate(x, size=(SIZE, SIZE), mode="bilinear", antialias=True, align_corners=False)
        with torch.no_grad():
            ref = cpu(x).numpy()
        got = sess.run(None, {"image": x.numpy()})[0]
        onnx_note = f"size {(OUT / 'photo_appeal.onnx').stat().st_size / 1e6:.1f} MB, max |torch - onnxruntime| on 8 images = {np.abs(ref - got).max():.4f} (score scale 0-100)"
    except Exception as e:  # keep the validation results even if export fails
        onnx_note = "not exported in this run" if str(e) == "skipped" else f"export failed: {type(e).__name__}: {e}"

    report = f"""# Photo-appeal model (Pawpularity)

Generated by `photo_appeal.py`{' (SMOKE TEST, numbers meaningless)' if SMOKE else ''}. All numbers are out-of-fold.

## Data and validation
- {len(df):,} photos, Pawpularity mean {y.mean():.1f}, std {y.std():.1f}; {(y == 100).mean():.1%} of photos sit at the capped value 100.
- {N_SPLITS}-fold StratifiedGroupKFold (stratified on score deciles). Photos with an identical 64-bit difference hash share a group, so duplicates never straddle train and validation ({n_dup} duplicate photos found).
- Fixed hyperparameters ({EPOCHS} epochs for the fine-tuned network), no early stopping and no model selection on validation folds.
- Input for all image models: whole photo squashed to {SIZE}x{SIZE} (no crop), which the browser reproduces with one canvas draw.

## Results (fold mean ± std)
{md_table(summary)}

- spearman: rank correlation between prediction and Pawpularity.
- pair_acc: for two random photos with different scores, how often the model orders them correctly (0.5 = coin flip). gap>=20 restricts to pairs at least 20 points apart.
- top20_overlap: share of the model's top 20% that is in the true top 20% (0.2 = chance).
- rmse: original competition metric, for reference.

## Error analysis (model 4, frozen embeddings + ridge: the one the demo ships)

### By actual score range
{md_table(by_actual, "{:.2f}")}

### By predicted decile
{md_table(by_pred, "{:.2f}")}

### By composition flag
{md_table(seg, "{:.2f}")}

## Fine-tuned network export (reference only)
{onnx_note}. The demo's ONNX file is model 4 fitted on all rows, exported by `src/export_photo_appeal_onnx.py`.
"""
    (OUT / "report.md").write_text(report, encoding="utf-8")
    (OUT / "metrics.json").write_text(json.dumps(raw, indent=2), encoding="utf-8")
    pd.DataFrame({"Id": df["Id"], "fold": fold_id, "Pawpularity": y, **{k: v for k, v in oof.items()}}).to_csv(OUT / "oof.csv", index=False)
    print(report)
    print(f"total {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
