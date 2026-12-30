"""M1: feature-set comparison and probability calibration for the wait-time model.

Questions answered here:
1. Does an ONNX-friendly numeric encoding (no native LightGBM categoricals) cost ranking quality?
2. How much of the signal comes from the rescuer-written description (length / content)?
   The product asks rescuers for a photo and basic fields, so a model that needs no
   description is the deployable one.
3. Does cross-fitted calibration fix the over-confidence seen in the baseline?

Usage:
    python -I src/wait_time_m1.py --train data/raw/adoption/train.csv --out reports/wait_time_m1
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss
from sklearn.model_selection import StratifiedGroupKFold

sys.path.insert(0, str(Path(__file__).resolve().parent))
from baseline_wait_time import LGB_PARAMS, LONG_STAY, N_SPLITS, md_table, ranking_metrics  # noqa: E402

SEEDS = [42, 7, 2027]
FREQ_COLS = ["Breed1", "Breed2", "State"]

FORM_COLS = [
    "Type", "Age", "Breed1", "Breed2", "Gender", "Color1", "Color2", "Color3",
    "MaturitySize", "FurLength", "Vaccinated", "Dewormed", "Sterilized", "Health",
    "Quantity", "Fee", "VideoAmt", "PhotoAmt",
]


def base_numeric(df: pd.DataFrame) -> pd.DataFrame:
    """Numeric-only features from the registration form. No description, no rescuer identity."""
    X = df[FORM_COLS].astype(float).copy()
    name = df["Name"].fillna("").str.strip()
    X["HasName"] = ((name != "") & ~name.str.lower().str.contains("no name")).astype(float)
    X["MixedBreed"] = ((df["Breed2"] != 0) | (df["Breed1"] == 307)).astype(float)
    X["DomesticHair"] = df["Breed1"].isin([264, 265, 266]).astype(float)
    X["NColors"] = (df[["Color1", "Color2", "Color3"]] != 0).sum(axis=1).astype(float)
    X["State"] = df["State"].astype(float)
    return X


def freq_maps(df_tr: pd.DataFrame) -> dict[str, dict[int, float]]:
    return {c: (df_tr[c].value_counts() / len(df_tr)).to_dict() for c in FREQ_COLS}


def add_freq(X: pd.DataFrame, df: pd.DataFrame, maps: dict) -> None:
    for c in FREQ_COLS:
        X[f"{c}Freq"] = df[c].map(maps[c]).fillna(0.0).to_numpy()


def desc_stats(df: pd.DataFrame) -> pd.DataFrame:
    d = df["Description"].fillna("")
    return pd.DataFrame({"DescLen": d.str.len().astype(float), "DescWords": d.str.split().str.len().astype(float)}, index=df.index)


def fit_lgb(Xtr, ytr, Xva):
    m = lgb.LGBMClassifier(**LGB_PARAMS)
    m.fit(Xtr, ytr)
    return m.predict_proba(Xva)


def run_config(df, y, groups, seed, use_desc_stats, use_tfidf):
    Xb = base_numeric(df)
    ds = desc_stats(df)
    text = df["Description"].fillna("").to_numpy()
    oof = np.zeros((len(y), 5))
    fold_id = np.full(len(y), -1)
    sgkf = StratifiedGroupKFold(n_splits=N_SPLITS, shuffle=True, random_state=seed)
    for f, (tr, va) in enumerate(sgkf.split(Xb, y, groups)):
        Xtr, Xva = Xb.iloc[tr].copy(), Xb.iloc[va].copy()
        maps = freq_maps(df.iloc[tr])
        add_freq(Xtr, df.iloc[tr], maps)
        add_freq(Xva, df.iloc[va], maps)
        if use_desc_stats:
            Xtr = pd.concat([Xtr, ds.iloc[tr]], axis=1)
            Xva = pd.concat([Xva, ds.iloc[va]], axis=1)
        if use_tfidf:
            tfidf = TfidfVectorizer(min_df=5, ngram_range=(1, 2), sublinear_tf=True, max_features=50000)
            svd = TruncatedSVD(n_components=32, random_state=seed)
            Ttr = svd.fit_transform(tfidf.fit_transform(text[tr]))
            Tva = svd.transform(tfidf.transform(text[va]))
            cols = [f"svd{i}" for i in range(32)]
            Xtr = pd.concat([Xtr, pd.DataFrame(Ttr, index=Xtr.index, columns=cols)], axis=1)
            Xva = pd.concat([Xva, pd.DataFrame(Tva, index=Xva.index, columns=cols)], axis=1)
        oof[va] = fit_lgb(Xtr, y[tr], Xva)
        fold_id[va] = f
    return oof, fold_id


def fold_metrics(y, score, fold_id) -> pd.DataFrame:
    return pd.DataFrame([ranking_metrics(y[fold_id == f], score[fold_id == f]) for f in np.unique(fold_id)])


def ece(y_true, p, bins=10) -> float:
    edges = np.quantile(p, np.linspace(0, 1, bins + 1))
    idx = np.clip(np.searchsorted(edges, p, side="right") - 1, 0, bins - 1)
    return float(sum((idx == b).mean() * abs(p[idx == b].mean() - y_true[idx == b].mean()) for b in range(bins) if (idx == b).any()))


def cross_fit_calibration(p, is_long, fold_id):
    """Fit the calibrator on the other folds' out-of-fold predictions, apply to the held-out fold."""
    iso, platt = np.zeros_like(p), np.zeros_like(p)
    logit = np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6)))
    for f in np.unique(fold_id):
        tr, va = fold_id != f, fold_id == f
        iso[va] = IsotonicRegression(out_of_bounds="clip", y_min=0, y_max=1).fit(p[tr], is_long[tr]).predict(p[va])
        lr = LogisticRegression(C=1e6).fit(logit[tr].reshape(-1, 1), is_long[tr])
        platt[va] = lr.predict_proba(logit[va].reshape(-1, 1))[:, 1]
    return iso, platt


def calib_rows(name, p, is_long, top_mask, single_mask):
    return {
        "probability": name,
        "brier": brier_score_loss(is_long, p),
        "log_loss": log_loss(is_long, np.clip(p, 1e-6, 1 - 1e-6)),
        "ECE": ece(is_long, p),
        "top-decile gap": p[top_mask].mean() - is_long[top_mask].mean(),
        "single-listing rescuer gap": p[single_mask].mean() - is_long[single_mask].mean(),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(args.train)
    y = df["AdoptionSpeed"].to_numpy()
    groups = df["RescuerID"].to_numpy()
    is_long = (y == LONG_STAY).astype(int)

    configs = {
        "B: form fields only (no description)": dict(use_desc_stats=False, use_tfidf=False),
        "A1: form + description length": dict(use_desc_stats=True, use_tfidf=False),
        "C: form + description length + TF-IDF/SVD(32)": dict(use_desc_stats=True, use_tfidf=True),
    }
    rows, raw, keep = [], {}, {}
    for name, kw in configs.items():
        per_seed = []
        for seed in SEEDS:
            oof, fold_id = run_config(df, y, groups, seed, **kw)
            fm = fold_metrics(y, oof @ np.arange(5), fold_id)
            per_seed.append(fm)
            if seed == SEEDS[0]:
                keep[name] = (oof, fold_id)
            print(name, seed, fm.mean().round(3).to_dict(), flush=True)
        allf = pd.concat(per_seed)
        seed_means = pd.DataFrame([d.mean() for d in per_seed])
        rows.append({"features": name, **{k: f"{allf[k].mean():.3f} ± {allf[k].std(ddof=1):.3f}" for k in allf.columns}})
        raw[name] = {k: {"mean": float(allf[k].mean()), "fold_std": float(allf[k].std(ddof=1)), "seed_std": float(seed_means[k].std(ddof=1))} for k in allf.columns}
    summary = pd.DataFrame(rows)

    # paired difference per fold (same folds within a seed), C vs A1 and A1 vs B, on seed 42
    def paired(a, b, metric="auc_long"):
        ya = fold_metrics(y, keep[a][0] @ np.arange(5), keep[a][1])[metric]
        yb = fold_metrics(y, keep[b][0] @ np.arange(5), keep[b][1])[metric]
        d = ya.to_numpy() - yb.to_numpy()
        return f"{d.mean():+.3f} (folds: {', '.join(f'{v:+.3f}' for v in d)})"

    names = list(configs)
    paired_txt = (
        f"- A1 minus B (value of description length), AUC: {paired(names[1], names[0])}\n"
        f"- C minus A1 (value of description content), AUC: {paired(names[2], names[1])}"
    )

    # ---------- calibration, for B and A1 ----------
    rc = df.groupby("RescuerID")["PetID"].transform("count").to_numpy()
    calib_tables = {}
    for name in names[:2]:
        oof, fold_id = keep[name]
        p = oof[:, LONG_STAY]
        iso, platt = cross_fit_calibration(p, is_long, fold_id)
        top = p >= np.quantile(p, 0.9)
        single = rc == 1
        calib_tables[name] = pd.DataFrame(
            [
                calib_rows("raw LightGBM", p, is_long, top, single),
                calib_rows("isotonic (cross-fitted)", iso, is_long, top, single),
                calib_rows("Platt (cross-fitted)", platt, is_long, top, single),
            ]
        )
        # ranking must not get worse from calibration
        calib_tables[name]["auc_long"] = [
            fold_metrics(y, s, fold_id)["auc_long"].mean() for s in (p, iso, platt)
        ]

    # display bands for the UI: tertiles of expected speed for model B
    oofB, foldB = keep[names[0]]
    es = oofB @ np.arange(5)
    band = pd.qcut(es, [0, 0.5, 0.8, 1.0], labels=["shorter wait (bottom 50%)", "longer wait (50-80%)", "longest wait (top 20%)"])
    band_tab = (
        pd.DataFrame({"band": band, "long": is_long, "fast": (y <= 1).astype(int), "speed": y})
        .groupby("band", observed=True)
        .agg(n=("long", "size"), not_adopted_100d=("long", "mean"), adopted_within_7d=("fast", "mean"), mean_speed=("speed", "mean"))
        .reset_index()
    )

    report = f"""# M1: wait-time model, feature sets and calibration

Generated by `src/wait_time_m1.py`. Grouped {N_SPLITS}-fold CV by RescuerID, repeated with split seeds {SEEDS}
(values: mean ± std over the {N_SPLITS * len(SEEDS)} folds). Score = E[AdoptionSpeed]. Same fixed LightGBM
hyperparameters as the baseline. All encodings (frequency maps, TF-IDF, SVD) are fitted inside each training fold.

## Feature sets
All three use a numeric-only encoding (integer codes plus in-fold frequency encoding for Breed1/Breed2/State),
so the model exports to ONNX without categorical-split support.

{md_table(summary)}

Baseline for reference (native categoricals + description length, seed 42 only): auc_long 0.738, prec@10% 0.649, spearman 0.390.

Paired fold differences (seed 42):
{paired_txt}

## Calibration of P(not adopted after 100 days)
Calibrators are fitted on the other folds' out-of-fold predictions and applied to the held-out fold.

### {names[0]}
{md_table(calib_tables[names[0]], "{:.4f}")}

### {names[1]}
{md_table(calib_tables[names[1]], "{:.4f}")}

`gap` = mean predicted minus actual rate. The single-listing-rescuer gap cannot be closed by a global
calibrator: it needs a rescuer-history feature, which this dataset cannot provide without look-ahead.

## Display bands (model B, out-of-fold)
The UI shows a band, not a number of days.

{md_table(band_tab)}
"""
    (out / "report.md").write_text(report, encoding="utf-8")
    (out / "metrics.json").write_text(json.dumps(raw, indent=2), encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
