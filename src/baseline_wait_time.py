"""Wait-time model baseline on PetFinder.my Adoption Prediction (train.csv).

Goal: rank pets by how long they are likely to wait, so the feed can surface
likely long-stayers first. We evaluate ranking quality, not exact class accuracy.

Usage:
    python -I src/baseline_wait_time.py --train data/raw/adoption/train.csv --out reports/baseline_wait_time

Validation: StratifiedGroupKFold grouped by RescuerID (no rescuer appears in
both train and validation). A plain StratifiedKFold run is reported only to
show how much the ungrouped split overstates performance.
"""
from __future__ import annotations

import argparse
import json
import warnings
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    cohen_kappa_score,
    confusion_matrix,
    ndcg_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

SEED = 42
N_SPLITS = 5
LONG_STAY = 4  # AdoptionSpeed == 4: not adopted after 100 days of listing

CAT_COLS = ["Type", "Breed1", "Breed2", "Gender", "Color1", "Color2", "Color3", "State"]
ORD_COLS = ["MaturitySize", "FurLength", "Vaccinated", "Dewormed", "Sterilized", "Health"]
NUM_COLS = ["Age", "Quantity", "Fee", "VideoAmt", "PhotoAmt"]
DERIVED = ["HasName", "DescLen", "DescWords", "MixedBreed", "NColors", "IsFree", "LogAge", "LogFee"]


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    """Features available at registration time. No label, no rescuer identity."""
    X = df[CAT_COLS + ORD_COLS + NUM_COLS].copy()
    name = df["Name"].fillna("").str.strip()
    desc = df["Description"].fillna("")
    X["HasName"] = ((name != "") & ~name.str.lower().str.contains("no name")).astype(int)
    X["DescLen"] = desc.str.len()
    X["DescWords"] = desc.str.split().str.len()
    X["MixedBreed"] = ((df["Breed2"] != 0) | (df["Breed1"] == 307)).astype(int)
    X["NColors"] = (df[["Color1", "Color2", "Color3"]] != 0).sum(axis=1)
    X["IsFree"] = (df["Fee"] == 0).astype(int)
    X["LogAge"] = np.log1p(df["Age"])
    X["LogFee"] = np.log1p(df["Fee"])
    for c in CAT_COLS:
        X[c] = X[c].astype("category")
    return X


# ---------- metrics ----------

def topk_stats(score: np.ndarray, is_long: np.ndarray, frac: float) -> tuple[float, float]:
    """Precision and recall for long-stay pets among the top `frac` by score."""
    k = max(1, int(round(len(score) * frac)))
    top = np.argsort(-score, kind="stable")[:k]
    hits = is_long[top].sum()
    return hits / k, hits / max(1, is_long.sum())


def ranking_metrics(y: np.ndarray, score: np.ndarray) -> dict:
    is_long = (y == LONG_STAY).astype(int)
    prev = is_long.mean()
    p10, r10 = topk_stats(score, is_long, 0.10)
    p20, r20 = topk_stats(score, is_long, 0.20)
    k10 = max(1, int(round(len(y) * 0.10)))
    return {
        "auc_long": roc_auc_score(is_long, score),
        "ap_long": average_precision_score(is_long, score),
        "prec@10%": p10,
        "lift@10%": p10 / prev,
        "prec@20%": p20,
        "recall@20%": r20,
        "spearman": spearmanr(score, y).statistic,
        "ndcg@10%": ndcg_score(y.reshape(1, -1), score.reshape(1, -1), k=k10),
    }


# ---------- models ----------

LGB_PARAMS = dict(
    objective="multiclass",
    num_class=5,
    learning_rate=0.03,
    n_estimators=500,
    num_leaves=31,
    min_child_samples=30,
    subsample=0.8,
    subsample_freq=1,
    colsample_bytree=0.7,
    reg_lambda=1.0,
    cat_smooth=20,
    random_state=SEED,
    verbose=-1,
    n_jobs=-1,
)


def fit_predict_lgb(Xtr, ytr, Xva):
    model = lgb.LGBMClassifier(**LGB_PARAMS)
    model.fit(Xtr, ytr)
    return model.predict_proba(Xva), model


def fit_predict_logreg(Xtr, ytr, Xva):
    num = ORD_COLS + NUM_COLS + DERIVED
    pre = ColumnTransformer(
        [
            ("cat", OneHotEncoder(handle_unknown="infrequent_if_exist", min_frequency=20), CAT_COLS),
            ("num", StandardScaler(), num),
        ]
    )
    pipe = make_pipeline(pre, LogisticRegression(max_iter=2000, C=0.5))
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        pipe.fit(Xtr, ytr)
    return pipe.predict_proba(Xva), None


def run_cv(X, y, groups, splitter, fit_predict, extra_feature=None):
    """Return out-of-fold class probabilities, fold ids and fitted models."""
    oof = np.zeros((len(y), 5))
    fold_id = np.full(len(y), -1)
    models = []
    split_groups = groups if isinstance(splitter, StratifiedGroupKFold) else None
    for f, (tr, va) in enumerate(splitter.split(X, y, split_groups)):
        Xtr, Xva = X.iloc[tr].copy(), X.iloc[va].copy()
        if extra_feature is not None:
            extra_feature(Xtr, Xva, tr, va)
        proba, model = fit_predict(Xtr, y[tr], Xva)
        oof[va] = proba
        fold_id[va] = f
        models.append(model)
    return oof, fold_id, models


def scores_from_proba(proba: np.ndarray) -> dict[str, np.ndarray]:
    return {"expected_speed": proba @ np.arange(5), "p_long": proba[:, LONG_STAY]}


def per_fold(y, score, fold_id) -> dict:
    rows = [ranking_metrics(y[fold_id == f], score[fold_id == f]) for f in np.unique(fold_id)]
    d = pd.DataFrame(rows)
    return {k: {"mean": float(d[k].mean()), "std": float(d[k].std(ddof=1))} for k in d.columns}


# ---------- error analysis ----------

def segment_table(df, y, p_long, col, name) -> pd.DataFrame:
    is_long = (y == LONG_STAY).astype(int)
    rows = []
    for val, idx in df.groupby(col, observed=True).indices.items():
        yl, pl = is_long[idx], p_long[idx]
        auc = roc_auc_score(yl, pl) if 0 < yl.sum() < len(yl) else np.nan
        rows.append(
            {
                "segment": name,
                "value": str(val),
                "n": len(idx),
                "long_rate": yl.mean(),
                "mean_pred": pl.mean(),
                "gap(pred-actual)": pl.mean() - yl.mean(),
                "auc_within": auc,
            }
        )
    return pd.DataFrame(rows)


def md_table(d: pd.DataFrame, floatfmt="{:.3f}") -> str:
    d = d.copy()
    for c in d.columns:
        if pd.api.types.is_float_dtype(d[c]):
            d[c] = d[c].map(lambda v: "" if pd.isna(v) else floatfmt.format(v))
    head = "| " + " | ".join(map(str, d.columns)) + " |"
    sep = "|" + "|".join(["---"] * len(d.columns)) + "|"
    body = ["| " + " | ".join(map(str, r)) + " |" for r in d.itertuples(index=False)]
    return "\n".join([head, sep, *body])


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
    X = build_features(df)
    is_long = (y == LONG_STAY).astype(int)
    rng = np.random.default_rng(SEED)

    sgkf = StratifiedGroupKFold(n_splits=N_SPLITS, shuffle=True, random_state=SEED)
    skf = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=SEED)

    # Fold ids of the grouped split, reused by the non-learned baselines.
    fold_g = np.full(len(y), -1)
    for f, (_, va) in enumerate(sgkf.split(X, y, groups)):
        fold_g[va] = f

    results: dict[str, dict] = {}

    # 1) No-information baseline. A constant (most-frequent-class) prediction
    #    gives every pet the same score; ties are broken at random.
    results["Random order (constant / majority-class prediction)"] = per_fold(y, rng.random(len(y)), fold_g)
    # 2) One-feature heuristic: older pets wait longer.
    results["Heuristic: Age only"] = per_fold(y, df["Age"].to_numpy(float) + rng.random(len(y)) * 1e-6, fold_g)

    # 3) Logistic regression
    oof_lr, fold_lr, _ = run_cv(X, y, groups, sgkf, fit_predict_logreg)
    s = scores_from_proba(oof_lr)
    results["Logistic regression, E[speed]"] = per_fold(y, s["expected_speed"], fold_lr)

    # 4) LightGBM, grouped CV (main model)
    oof, fold_id, models = run_cv(X, y, groups, sgkf, fit_predict_lgb)
    s_main = scores_from_proba(oof)
    results["LightGBM, E[speed]"] = per_fold(y, s_main["expected_speed"], fold_id)
    results["LightGBM, P(long stay)"] = per_fold(y, s_main["p_long"], fold_id)

    # 5) Ablation: add the rescuer's listing count (label-free, known at registration
    #    in a live system). Counted over the whole file, so it is transductive.
    rc_all = df.groupby("RescuerID")["PetID"].transform("count").to_numpy()

    def add_rc(Xtr, Xva, tr, va):
        Xtr["RescuerCount"] = rc_all[tr]
        Xva["RescuerCount"] = rc_all[va]

    oof_rc, fold_rc, _ = run_cv(X, y, groups, sgkf, fit_predict_lgb, extra_feature=add_rc)
    results["LightGBM + rescuer listing count, E[speed]"] = per_fold(
        y, scores_from_proba(oof_rc)["expected_speed"], fold_rc
    )

    # 6) Leakage check: same model, ungrouped split
    oof_ng, fold_ng, _ = run_cv(X, y, groups, skf, fit_predict_lgb)
    results["LightGBM, E[speed] -- UNGROUPED split (optimistic)"] = per_fold(
        y, scores_from_proba(oof_ng)["expected_speed"], fold_ng
    )

    metric_names = list(next(iter(results.values())).keys())
    summary = pd.DataFrame(
        [{"model": m, **{k: f"{v[k]['mean']:.3f} ± {v[k]['std']:.3f}" for k in metric_names}} for m, v in results.items()]
    )

    # ---------- error analysis on main model OOF ----------
    p_long = s_main["p_long"]
    exp_speed = s_main["expected_speed"]

    seg = df.copy()
    seg["TypeName"] = seg["Type"].map({1: "Dog", 2: "Cat"})
    seg["AgeBin"] = pd.cut(seg["Age"], [-1, 2, 6, 12, 36, 1000], labels=["0-2m", "3-6m", "7-12m", "13-36m", "37m+"])
    seg["QtyBin"] = np.where(seg["Quantity"] > 1, "group (2+)", "single")
    seg["PhotoBin"] = pd.cut(seg["PhotoAmt"], [-1, 0, 3, 1000], labels=["0", "1-3", "4+"])
    seg["FeeBin"] = np.where(seg["Fee"] > 0, "fee > 0", "free")
    seg["HealthName"] = seg["Health"].map({1: "healthy", 2: "minor injury", 3: "serious injury", 0: "unspecified"})
    seg["DescBin"] = np.where(seg["Description"].fillna("").str.len() == 0, "no description", "has description")
    seg["RescuerBin"] = pd.cut(rc_all, [0, 1, 5, 20, 100000], labels=["1", "2-5", "6-20", "21+"])
    seg_tables = pd.concat(
        [
            segment_table(seg, y, p_long, c, n)
            for c, n in [
                ("TypeName", "species"),
                ("AgeBin", "age"),
                ("QtyBin", "quantity"),
                ("PhotoBin", "photos"),
                ("FeeBin", "fee"),
                ("HealthName", "health"),
                ("DescBin", "description"),
                ("RescuerBin", "rescuer listings"),
            ]
        ],
        ignore_index=True,
    )

    # calibration by decile of P(long stay)
    dec = pd.qcut(p_long, 10, labels=False, duplicates="drop")
    calib = (
        pd.DataFrame({"decile": dec, "pred": p_long, "actual": is_long})
        .groupby("decile")
        .agg(n=("pred", "size"), mean_pred=("pred", "mean"), actual_long_rate=("actual", "mean"))
        .reset_index()
    )
    calib["mean_speed"] = pd.Series(y).groupby(dec).mean().to_numpy()

    # misses vs hits among true long-stayers; false alarms among top-ranked
    rank_pct = pd.Series(exp_speed).rank(pct=True).to_numpy()
    groups_err = {
        "all pets": np.ones(len(y), bool),
        "long-stay, caught (top 20%)": (is_long == 1) & (rank_pct >= 0.8),
        "long-stay, MISSED (bottom 50%)": (is_long == 1) & (rank_pct < 0.5),
        "FALSE ALARM (top 10%, adopted <= 7 days)": (y <= 1) & (rank_pct >= 0.9),
    }
    prof = []
    for name, m in groups_err.items():
        d = df[m]
        prof.append(
            {
                "group": name,
                "n": int(m.sum()),
                "median_age_m": d["Age"].median(),
                "dog_share": (d["Type"] == 1).mean(),
                "mixed_breed": X.loc[m, "MixedBreed"].mean(),
                "group_listing": (d["Quantity"] > 1).mean(),
                "mean_photos": d["PhotoAmt"].mean(),
                "free": (d["Fee"] == 0).mean(),
                "sterilized": (d["Sterilized"] == 1).mean(),
                "not_healthy": (d["Health"] > 1).mean(),
                "median_desc_len": d["Description"].fillna("").str.len().median(),
            }
        )
    prof = pd.DataFrame(prof)

    # how many long-stayers sit in each half / quintile of the ranking
    quint = pd.cut(rank_pct, [0, 0.2, 0.4, 0.6, 0.8, 1.0], labels=["bottom 20%", "20-40%", "40-60%", "60-80%", "top 20%"])
    quint_tab = (
        pd.DataFrame({"rank_quintile": quint, "long": is_long, "speed": y})
        .groupby("rank_quintile", observed=True)
        .agg(n=("long", "size"), long_rate=("long", "mean"), share_of_all_long=("long", "sum"), mean_speed=("speed", "mean"))
        .reset_index()
    )
    quint_tab["share_of_all_long"] = quint_tab["share_of_all_long"] / is_long.sum()

    cm = confusion_matrix(y, oof.argmax(1), labels=range(5))
    cm_df = pd.DataFrame(cm, columns=[f"pred {i}" for i in range(5)])
    cm_df.insert(0, "actual", [f"speed {i}" for i in range(5)])
    qwk = cohen_kappa_score(y, oof.argmax(1), weights="quadratic")
    acc = float((oof.argmax(1) == y).mean())
    maj_acc = float(pd.Series(y).value_counts(normalize=True).max())

    imp = (
        pd.DataFrame(
            {
                "feature": X.columns,
                "gain_share": np.mean([m.booster_.feature_importance("gain") for m in models], axis=0),
            }
        )
        .assign(gain_share=lambda d: d["gain_share"] / d["gain_share"].sum())
        .sort_values("gain_share", ascending=False)
        .head(12)
    )

    class_dist = pd.Series(y).value_counts(normalize=True).sort_index()
    n_resc = df["RescuerID"].nunique()

    report = f"""# Wait-time model baseline (Adoption Prediction, train.csv)

Generated by `src/baseline_wait_time.py`. All numbers are out-of-fold.

## Data
- Rows: {len(df):,} profiles, {n_resc:,} rescuers. Top-10 rescuers hold {df['RescuerID'].value_counts().head(10).sum() / len(df):.1%} of rows.
- AdoptionSpeed share: {", ".join(f"{k}: {v:.1%}" for k, v in class_dist.items())}
- "Long stay" = AdoptionSpeed 4 (not adopted after 100 days), prevalence {is_long.mean():.1%}.

## Validation
- {N_SPLITS}-fold StratifiedGroupKFold grouped by RescuerID, seed {SEED}. Values are fold mean ± std.
- LightGBM hyperparameters are fixed in advance (no early stopping, no tuning on validation folds).
- Features: profile fields a rescuer types at registration plus simple derived ones. No image, no text embedding, no rescuer identity.

## Ranking results
{md_table(summary)}

- auc_long / ap_long: ROC-AUC and average precision for long stay.
- prec@10%, prec@20%: share of long-stay pets among the top 10% / 20% ranked. lift@10% = prec@10% / prevalence.
- recall@20%: share of all long-stay pets found in the top 20%.
- spearman: rank correlation between score and AdoptionSpeed (all 5 levels).
- ndcg@10%: NDCG with AdoptionSpeed as gain, cut at the top 10%.

Reference (original competition metric, argmax class, untuned thresholds): QWK {qwk:.3f}, accuracy {acc:.3f} vs majority-class accuracy {maj_acc:.3f}.

## Error analysis (LightGBM, grouped CV)

### Where the long-stay pets land in the ranking (score = E[speed])
{md_table(quint_tab)}

### Calibration of P(long stay) by decile
{md_table(calib)}

### Segments
`gap` = mean predicted P(long stay) minus actual rate. `auc_within` = ranking quality inside the segment.

{md_table(seg_tables)}

### Profiles of hits, misses and false alarms
{md_table(prof, "{:.2f}")}

### Confusion matrix (argmax class)
{md_table(cm_df)}

### Feature importance (gain share, mean of folds)
{md_table(imp)}
"""
    (out / "report.md").write_text(report, encoding="utf-8")
    (out / "metrics.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    pd.DataFrame(
        {"PetID": df["PetID"], "fold": fold_id, "AdoptionSpeed": y, "expected_speed": exp_speed, "p_long": p_long}
    ).to_csv(out / "oof_lightgbm.csv", index=False)
    print(report)


if __name__ == "__main__":
    main()
