"""Train the final wait-time model on all rows and export it for in-browser inference.

Outputs (in --out):
    wait_time.onnx        LightGBM multiclass model, input float32 [N, F], output probabilities [N, 5]
    wait_time_meta.json   feature order, frequency maps, calibration and display-band thresholds
    wait_time_testvectors.json  a few input rows with expected outputs, for the browser parity check

Usage:
    .venv/Scripts/python -I src/export_wait_time_onnx.py --train data/raw/adoption/train.csv --out models [--desc]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import onnx
import onnxruntime as ort
import pandas as pd
from onnxmltools import convert_lightgbm
from onnxmltools.convert.common.data_types import FloatTensorType
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedGroupKFold

sys.path.insert(0, str(Path(__file__).resolve().parent))
from baseline_wait_time import LGB_PARAMS, LONG_STAY, N_SPLITS, SEED  # noqa: E402
from wait_time_m1 import add_freq, base_numeric, desc_stats, freq_maps  # noqa: E402


def features(df, maps, use_desc):
    X = base_numeric(df)
    add_freq(X, df, maps)
    if use_desc:
        X = pd.concat([X, desc_stats(df)], axis=1)
    return X


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--desc", action="store_true", help="include description length features")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(args.train)
    y = df["AdoptionSpeed"].to_numpy()
    is_long = (y == LONG_STAY).astype(int)

    # Out-of-fold predictions (grouped by rescuer) -> calibration and band thresholds.
    oof = np.zeros((len(y), 5))
    sgkf = StratifiedGroupKFold(n_splits=N_SPLITS, shuffle=True, random_state=SEED)
    for tr, va in sgkf.split(df, y, df["RescuerID"]):
        maps = freq_maps(df.iloc[tr])
        m = lgb.LGBMClassifier(**LGB_PARAMS).fit(features(df.iloc[tr], maps, args.desc), y[tr])
        oof[va] = m.predict_proba(features(df.iloc[va], maps, args.desc))
    p = np.clip(oof[:, LONG_STAY], 1e-6, 1 - 1e-6)
    platt = LogisticRegression(C=1e6).fit(np.log(p / (1 - p)).reshape(-1, 1), is_long)
    exp_speed = oof @ np.arange(5)
    q50, q80 = np.quantile(exp_speed, [0.5, 0.8])

    # Final model on all rows.
    maps = freq_maps(df)
    X = features(df, maps, args.desc)
    model = lgb.LGBMClassifier(**LGB_PARAMS).fit(X, y)

    onx = convert_lightgbm(
        model, initial_types=[("input", FloatTensorType([None, X.shape[1]]))], zipmap=False, target_opset=15
    )
    onx.ir_version = min(onx.ir_version, 9)
    onnx.save(onx, out / "wait_time.onnx")

    sess = ort.InferenceSession(str(out / "wait_time.onnx"), providers=["CPUExecutionProvider"])
    Xf = X.to_numpy(np.float32)
    outs = sess.run(None, {"input": Xf})
    proba_onnx = next(o for o in outs if getattr(o, "ndim", 0) == 2)
    proba_lgb = model.predict_proba(X)
    diff = float(np.abs(proba_onnx - proba_lgb).max())
    rank_same = float(np.corrcoef(proba_onnx @ np.arange(5), proba_lgb @ np.arange(5))[0, 1])

    meta = {
        "model": "wait_time.onnx",
        "input_name": "input",
        "output_names": [o.name for o in sess.get_outputs()],
        "features": list(X.columns),
        "freq_maps": {c: {str(int(k)): float(v) for k, v in mp.items()} for c, mp in maps.items()},
        "score": "expected_speed = sum_k k * P(AdoptionSpeed = k)",
        "calibration_p_long": {"type": "platt_on_logit", "a": float(platt.coef_[0, 0]), "b": float(platt.intercept_[0])},
        "bands_expected_speed": {"longer_wait_from": float(q50), "longest_wait_from": float(q80)},
        "training_rows": int(len(df)),
        "note": "Trained on PetFinder.my Adoption Prediction train.csv (2018 Malaysian listings). Ranking aid, not a forecast in days.",
    }
    (out / "wait_time_meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")

    idx = np.random.default_rng(SEED).choice(len(df), 20, replace=False)
    vec = {"inputs": Xf[idx].tolist(), "proba": proba_onnx[idx].astype(float).tolist()}
    (out / "wait_time_testvectors.json").write_text(json.dumps(vec), encoding="utf-8")

    size_kb = (out / "wait_time.onnx").stat().st_size / 1024
    print(f"features={X.shape[1]} onnx_size_kb={size_kb:.0f} max_abs_prob_diff={diff:.2e} score_corr={rank_same:.6f}")
    print("outputs:", meta["output_names"], "platt:", meta["calibration_p_long"], "bands:", meta["bands_expected_speed"])


if __name__ == "__main__":
    main()
