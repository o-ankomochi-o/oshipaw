"""Assemble the public Kaggle notebook from the repository's own source files.

The notebook embeds src/*.py verbatim (as %%writefile cells) and then calls them, so the code a
reader sees on Kaggle is the code in the repository.

    python kaggle_kernels/fur_good_notebook/build_notebook.py            -> fur_good_notebook.ipynb
    python kaggle_kernels/fur_good_notebook/build_notebook.py --script X -> also a plain .py for a local dry run
"""
from __future__ import annotations

import json
import sys
import textwrap
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

MODULES = {
    "baseline_wait_time.py": ROOT / "src" / "baseline_wait_time.py",
    "wait_time_m1.py": ROOT / "src" / "wait_time_m1.py",
    "photo_appeal.py": ROOT / "kaggle_kernels" / "photo_appeal" / "photo_appeal.py",
    "sim_fundraising.py": ROOT / "src" / "sim_fundraising.py",
    "sim_abuse.py": ROOT / "src" / "sim_abuse.py",
}

CELLS: list[tuple[str, str]] = []
md = lambda s: CELLS.append(("md", textwrap.dedent(s).strip()))
code = lambda s: CELLS.append(("code", textwrap.dedent(s).strip()))
module = lambda name: CELLS.append(("file", name))

md("""
# Fan pages for the pets who wait longest: models and simulations

This notebook is the analysis behind our entry for **PetFinder.my - AI Fur Good**.

**The idea.** A rescuer registers a pet once. The site turns the profile into a fan page, and visitors
back a pet they like with a small monthly amount or a one-off "treat" (digital only, mock payments).
Pets that are likely to wait longest are shown first, sponsors add money to *paid* support only, and
when a pet is adopted its monthly fans are offered another pet who is still waiting.

**What machine learning does in it.**

| Part | Data | Used for |
|---|---|---|
| 1. Wait-time model | Adoption Prediction (`AdoptionSpeed`) | Ordering the feed: likely long-stayers first. Evaluated as a ranking. |
| 2. Photo-appeal model | Pawpularity | Picking the cover photo among a pet's own photos, and ordering pets inside a wait group. |
| 3. Simulations | Parts 1's predictions + stated assumptions | Does "long-stayers first" raise more money? Can fake engagement drain sponsor money? |

**How to read the results.** Every model is compared with trivial baselines on the same folds, folds
never split a rescuer (part 1) or a duplicated photo (part 2), hyperparameters are fixed in advance,
and each part ends with what the model gets wrong. Part 3 is a simulation: its supporter and attacker
behaviour is assumed, not observed, and it is written up as such.

**Data use.** Only the competition's own data is read. Nothing is scraped or copied from the live
PetFinder.my site. The only synthetic data is in part 3 (simulated supporters and attackers), and the
way it is generated is the code shown there. The cells marked *module* contain files from the project
repository unchanged; the short cells after them run those files.
""")

code("""
import contextlib, io, os, sys, warnings
from pathlib import Path

import numpy as np
import pandas as pd
from IPython.display import Image, Markdown, display

warnings.filterwarnings("ignore")
pd.set_option("display.max_colwidth", 80)
WORK = Path("/kaggle/working") if Path("/kaggle/working").exists() else Path.cwd()
os.chdir(WORK)
sys.path.insert(0, str(WORK))
os.environ["SIM_OUT"] = str(WORK / "simulation")


def find_csv(column: str, fallback: str) -> Path:
    # the mount point under /kaggle/input differs between Kaggle images, so search for the file
    for root, _, files in os.walk("/kaggle/input"):
        if "train.csv" in files and column in pd.read_csv(Path(root) / "train.csv", nrows=0).columns:
            return Path(root) / "train.csv"
    return Path(fallback)


ADOPTION_CSV = find_csv("AdoptionSpeed", os.environ.get("ADOPTION_CSV", "data/raw/adoption/train.csv"))
print("adoption data:", ADOPTION_CSV)
""")

md("""
## 1. Wait-time model

**Target.** `AdoptionSpeed` has five levels, from 0 (adopted on the listing day) to 4 (not adopted after
100 days). The product needs an *order*, not a class: which pets should be seen first because they are
likely to wait. So the score is the expected level, E[AdoptionSpeed], and the headline metrics are
ranking metrics for "long stay" (level 4): ROC-AUC, precision in the top 10% and 20% of the ranking,
and the rank correlation with all five levels.

**Validation.** 5-fold `StratifiedGroupKFold` grouped by `RescuerID`. A few rescuers list hundreds of
pets, and their listings resemble each other; a plain split lets the model recognise the rescuer. The
ungrouped result is shown below only to make that optimism visible.

*Module: baseline features, metrics and models.*
""")
module("baseline_wait_time.py")
md("*Module: browser-friendly encoding, feature-set comparison and calibration.*")
module("wait_time_m1.py")

code("""
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold

import baseline_wait_time as bw
import wait_time_m1 as m1

df = pd.read_csv(ADOPTION_CSV)
y = df["AdoptionSpeed"].to_numpy()
groups = df["RescuerID"].to_numpy()
is_long = (y == bw.LONG_STAY).astype(int)
print(f"{len(df):,} profiles from {df['RescuerID'].nunique():,} rescuers; "
      f"the 10 largest rescuers hold {df['RescuerID'].value_counts().head(10).sum() / len(df):.1%} of them")
print("AdoptionSpeed shares:", pd.Series(y).value_counts(normalize=True).sort_index().round(3).to_dict())

X = bw.build_features(df)
rng = np.random.default_rng(bw.SEED)
sgkf = StratifiedGroupKFold(n_splits=bw.N_SPLITS, shuffle=True, random_state=bw.SEED)
skf = StratifiedKFold(n_splits=bw.N_SPLITS, shuffle=True, random_state=bw.SEED)
fold_g = np.full(len(y), -1)
for f, (_, va) in enumerate(sgkf.split(X, y, groups)):
    fold_g[va] = f

SHOW = ["auc_long", "prec@10%", "prec@20%", "recall@20%", "spearman"]
fmt = lambda r: {k: f"{r[k]['mean']:.3f} ± {r[k]['std']:.3f}" for k in SHOW}
E = lambda proba: proba @ np.arange(5)

rows = {}
rows["Random order (what a constant prediction gives)"] = bw.per_fold(y, rng.random(len(y)), fold_g)
rows["One rule: older pets first"] = bw.per_fold(y, df["Age"].to_numpy(float) + rng.random(len(y)) * 1e-6, fold_g)
oof_lr, fold_lr, _ = bw.run_cv(X, y, groups, sgkf, bw.fit_predict_logreg)
rows["Logistic regression"] = bw.per_fold(y, E(oof_lr), fold_lr)
oof_gbm, fold_gbm, _ = bw.run_cv(X, y, groups, sgkf, bw.fit_predict_lgb)
rows["LightGBM"] = bw.per_fold(y, E(oof_gbm), fold_gbm)
oof_ng, fold_ng, _ = bw.run_cv(X, y, groups, skf, bw.fit_predict_lgb)
rows["LightGBM, split that ignores rescuers (optimistic, not used)"] = bw.per_fold(y, E(oof_ng), fold_ng)

print(f"\\nShare of long-stay pets overall: {is_long.mean():.1%} (this is what prec@k equals for a random order)")
baseline_table = pd.DataFrame({k: fmt(v) for k, v in rows.items()}).T
display(baseline_table)
""")

md("""
**Reading the table.** The learned models are compared with a random order and with a single rule
(age). The gap between the last two rows is the optimism of a split that ignores rescuers; all numbers
quoted elsewhere come from the grouped split.

### 1.1 Which inputs does the deployed model need?

The demo runs the model in the visitor's browser, so the model must work from what a rescuer types
into a short form. We compare three inputs, each with three different fold assignments:

- **B**: form fields only (species, age, breed, colours, size, health, fee, number of photos, ...),
  encoded as plain numbers so the model exports to ONNX;
- **A1**: B plus the length of the free-text description;
- **C**: A1 plus the content of the description (TF-IDF reduced to 32 dimensions).
""")

code("""
configs = {
    "B: form fields only": dict(use_desc_stats=False, use_tfidf=False),
    "A1: + description length": dict(use_desc_stats=True, use_tfidf=False),
    "C: + description content (TF-IDF/SVD)": dict(use_desc_stats=True, use_tfidf=True),
}
seeds = m1.SEEDS[: int(os.environ.get("WAIT_SEEDS", len(m1.SEEDS)))]
table, keep = {}, {}
for name, kw in configs.items():
    per_seed = []
    for seed in seeds:
        oof, fold_id = m1.run_config(df, y, groups, seed, **kw)
        per_seed.append(m1.fold_metrics(y, E(oof), fold_id))
        if seed == seeds[0]:
            keep[name] = (oof, fold_id)
    allf = pd.concat(per_seed)
    table[name] = {k: f"{allf[k].mean():.3f} ± {allf[k].std(ddof=1):.3f}" for k in SHOW}
print(f"mean ± std over {bw.N_SPLITS * len(seeds)} folds ({len(seeds)} fold assignments)")
feature_table = pd.DataFrame(table).T
display(feature_table)
""")

md("""
**Decision.** The differences between the three are small next to the fold-to-fold spread, so the demo
uses **B**: it needs no free text, which keeps registration short and keeps rescuer-written text out of
the model.

### 1.2 Is the probability trustworthy, and what does the page show?

A ranking does not need calibrated probabilities, but the page must not show a number that claims more
than the model knows. We check the predicted probability of "not adopted after 100 days" against what
happened, with and without a calibration step fitted on other folds, and then define what is displayed:
three groups, not a number of days.
""")

code("""
oofB, foldB = keep["B: form fields only"]
p = oofB[:, bw.LONG_STAY]
iso, platt = m1.cross_fit_calibration(p, is_long, foldB)
listings = df.groupby("RescuerID")["PetID"].transform("count").to_numpy()
top, single = p >= np.quantile(p, 0.9), listings == 1
cal = pd.DataFrame([m1.calib_rows(n, v, is_long, top, single) for n, v in
                    [("raw LightGBM", p), ("isotonic (cross-fitted)", iso), ("Platt scaling (cross-fitted)", platt)]])
display(cal.round(4))
print("gap = mean predicted probability minus the actual rate; 'single-listing rescuer' = rescuers with one pet in the data")

es = E(oofB)
LONGER_FROM, LONGEST_FROM = np.quantile(es, [0.5, 0.8])
band = (es >= LONGER_FROM).astype(int) + (es >= LONGEST_FROM).astype(int)
names = np.array(["shorter wait (bottom 50%)", "longer wait (50-80%)", "longest wait (top 20%)"])
bands = (pd.DataFrame({"group shown on the page": names[band], "long": is_long, "fast": (y <= 1).astype(int), "speed": y})
         .groupby("group shown on the page", sort=False)
         .agg(pets=("long", "size"), not_adopted_after_100_days=("long", "mean"), adopted_within_7_days=("fast", "mean"), mean_AdoptionSpeed=("speed", "mean"))
         .loc[names].round(3))
display(bands)
""")

md("""
### 1.3 What the model gets wrong
""")

code("""
rank_pct = pd.Series(es).rank(pct=True).to_numpy()
quint = pd.cut(rank_pct, [0, 0.2, 0.4, 0.6, 0.8, 1.0], labels=["bottom 20%", "20-40%", "40-60%", "60-80%", "top 20%"])
q = (pd.DataFrame({"position in the ranking": quint, "long": is_long}).groupby("position in the ranking", observed=True)
     .agg(pets=("long", "size"), long_stay_rate=("long", "mean"), share_of_all_long_stay_pets=("long", "sum")))
q["share_of_all_long_stay_pets"] /= is_long.sum()
display(q.round(3))

seg = df.copy()
seg["age"] = pd.cut(seg["Age"], [-1, 2, 6, 12, 36, 1000], labels=["0-2 months", "3-6", "7-12", "13-36", "37+"])
seg["photos"] = pd.cut(seg["PhotoAmt"], [-1, 0, 3, 1000], labels=["none", "1-3", "4+"])
seg["rescuer's listings"] = pd.cut(listings, [0, 1, 5, 20, 100000], labels=["1", "2-5", "6-20", "21+"])
segs = pd.concat([bw.segment_table(seg, y, platt, c, c) for c in ["age", "photos", "rescuer's listings"]], ignore_index=True)
display(segs.round(3))

missed = (is_long == 1) & (rank_pct < 0.5)
alarm = (y <= 1) & (rank_pct >= 0.9)
prof = pd.DataFrame({name: {"pets": int(m.sum()), "median age (months)": df.loc[m, "Age"].median(), "mean photos": round(df.loc[m, "PhotoAmt"].mean(), 2)}
                     for name, m in [("all pets", np.ones(len(y), bool)), ("long-stay pets ranked in the bottom half (missed)", missed),
                                     ("top 10% of the ranking but adopted within a week (false alarm)", alarm)]}).T
display(prof)

# the aggregate tables above, saved as a file (no per-pet rows)
parts = {"baselines": baseline_table, "feature sets": feature_table, "calibration": cal.round(4), "groups shown": bands, "ranking quintiles": q.round(3), "segments": segs.round(3), "profiles": prof}
(WORK / "wait_time_summary.txt").write_text("\\n\\n".join(f"## {k}\\n{v.to_string()}" for k, v in parts.items()), encoding="utf-8")
""")

md("""
**Limits of part 1.**

- The ranking is useful, not sharp: about a quarter of the long-stay pets are still ranked in the
  lower half. On paper they look like any other listing (same median age as all pets), so the form
  fields alone cannot tell them apart.
- The probability is too low for rescuers with a single listing even after calibration. Fixing that
  needs the rescuer's history, which this data cannot supply without looking ahead.
- The data is from listings in Malaysia in 2018. Behaviour elsewhere, or today, may differ.
- The number of photos is an input, and pets with no photo wait longest. The model reflects that
  pattern; it does not show that adding photos causes faster adoption.
- For these reasons the page shows one of three groups and never a number of days.

## 2. Photo-appeal model

**Use.** Among the photos a rescuer uploads for one pet, choose the cover. So again ranking comes
first (rank correlation, and how often two photos are put in the right order); RMSE, the original
competition metric, is reported for reference.

**Validation.** 5 folds, stratified on the score. Photos with the same perceptual hash share a fold, so
a duplicated photo cannot be in training and validation at once.

**Models compared.** (1) the mean, (2) a linear model on the 12 hand-labelled composition flags,
(3) LightGBM on flags plus simple image statistics, (4) a linear model on the embeddings of a frozen
ImageNet MobileNetV3-Large, (5) the same network fine-tuned end to end (only when a GPU is available).
The demo ships model 4.

*Module: data loading, metrics and the five models.*
""")
module("photo_appeal.py")

code("""
import torch

os.environ["PAW_FINETUNE"] = "1" if torch.cuda.is_available() else "0"
os.environ["PAW_EXPORT"] = "0"
import photo_appeal

with contextlib.redirect_stdout(io.StringIO()):
    photo_appeal.main()
(photo_appeal.OUT / "oof.csv").unlink(missing_ok=True)  # per-photo predictions are not published
display(Markdown((photo_appeal.OUT / "report.md").read_text(encoding="utf-8")))
""")

md("""
**Limits of part 2.**

- The signal is modest. The model is right about the order of two photos clearly more often than a
  coin, and far from always; it is a tie-breaker for the cover, and the rescuer can override it.
- Pawpularity compares photos of *different* pets. We use the model to compare photos of the *same*
  pet, which this data cannot validate directly.
- It scores any image, including one with no animal in it. The demo has no guard for that yet.
- Fine-tuning the whole network did not beat the frozen network with a linear layer on this amount of
  data, so the simpler and cheaper model is the one shipped.

## 3. Simulations

Two questions that the competition data cannot answer directly, because it contains no donations:

- **3.1** If the feed puts likely long-stayers first, is more money raised?
- **3.2** Can fake engagement drain a sponsor's matching budget, and which rules limit that?

Both simulations use the real pets and the out-of-fold predictions from part 1 (so the ranking is as
imperfect as the real model). **Everything about supporters and attackers is assumed.** The assumptions
are listed at the top of each report and varied in the sensitivity tables. Only ratios under stated
assumptions are meaningful; the absolute amounts are not forecasts.

*Module: fundraising simulation.*
""")
module("sim_fundraising.py")
code("""
import sim_fundraising as sf

pets = {"speed": y, "es": es, "band": band, "type": df["Type"].to_numpy()}
sf.main(pets, n_seeds=int(os.environ.get("SIM_SEEDS", 8)), quiet=True)
report = (sf.OUT / "fundraising.md").read_text(encoding="utf-8").replace("![ratio](fundraising_ratio.png)", "")
display(Markdown(report))
display(Image(str(sf.OUT / "fundraising_ratio.png")))
""")

md("""
**What 3.1 says.**

- With one-off support only, the feed order moves money between pets and does not create any. If
  long-stay pets are also less appealing to supporters, putting them first loses money.
- With monthly pledges, putting long-stayers first raises more, because a pledge to a pet that stays
  listed keeps being charged. The size depends on things the data does not contain: how long a
  never-adopted pet stays listed after day 100, and how many supports are monthly.
- Offering to move a pledge when a pet is adopted is a bigger lever than the feed order, and depends
  strongly on how many fans accept. That acceptance rate is the first thing a pilot should measure.
- Ordering by photo score raises more than ordering by wait group. The wait group decides *who* gets
  the money. A fixed order inside a group sends most support to a handful of pets, which is why the
  demo reshuffles the order inside a group every day; the setting is a judgment between total money
  and spread.

*Module: sponsor-matching abuse simulation. `Matcher` is a Python port of the demo's JavaScript rule.*
""")
module("sim_abuse.py")
code("""
import sim_abuse as sa

sa.DATA = {"speed": y, "es": es, "longer_from": LONGER_FROM, "longest_from": LONGEST_FROM}
sa.main(parity_check=False, quiet=True)
report = (sa.OUT / "abuse.md").read_text(encoding="utf-8").replace("![capture](abuse_capture.png)", "")
display(Markdown(report))
display(Image(str(sa.OUT / "abuse_capture.png")))
""")

md("""
**What 3.2 says.**

- Matching *paid* support only does what it is meant to do: accounts that cannot pay unlock nothing,
  while a match triggered by free likes loses most of the budget to a small bot farm.
- It does not stop a rescuer paying their own pets from several accounts: the money comes back to
  them, so the cost is only the payment fee. Monthly caps per pet and per fan reduce this and cost
  honest fans little, but they bound the loss; they do not remove it.
- A real deployment also needs payer and recipient to be different people, verified rescuers, and
  matches released after the chargeback window. The demo does not have these.

## 4. From this notebook to the demo

- The wait-time model (inputs B) is fitted on all rows, exported to ONNX and run in the browser with
  onnxruntime-web. The browser's feature encoding and outputs are checked against Python on a set of
  synthetic profiles in the repository.
- The photo model (model 4) is exported as one ONNX file that takes the image and returns the score.
- Nothing is sent to a server: both models run on the visitor's device, and the site is static files.
  That is the reason for choosing small models throughout.
- Profile text on a fan page is produced from the form fields by fixed templates and labelled as
  auto-generated. It states only what the rescuer entered.
- Payments in the demo are mock payments. No card details are requested and no payment provider is
  contacted.
""")


def to_ipynb() -> dict:
    cells = []
    for kind, body in CELLS:
        if kind == "md":
            cells.append({"cell_type": "markdown", "metadata": {}, "source": body})
            continue
        if kind == "file":
            body = f"%%writefile {body}\n" + MODULES[body].read_text(encoding="utf-8").rstrip() + "\n"
            meta = {"_kg_hide-input": True}
        else:
            meta = {}
        cells.append({"cell_type": "code", "metadata": meta, "execution_count": None, "outputs": [], "source": body})
    return {
        "cells": cells,
        "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}, "language_info": {"name": "python"}},
        "nbformat": 4,
        "nbformat_minor": 5,
    }


def to_script() -> str:
    """Plain Python for a local dry run (Windows multiprocessing needs the __main__ guard)."""
    out = ["import shutil, sys, types", "from pathlib import Path", "if __name__ == '__main__':",
           "    _d = types.ModuleType('IPython.display')  # stand-in so the dry run needs no Jupyter",
           "    _d.display, _d.Markdown, _d.Image = print, (lambda s: s), (lambda p: p)",
           "    _i = types.ModuleType('IPython'); _i.get_ipython = lambda: None", "    sys.modules['IPython'], sys.modules['IPython.display'] = _i, _d"]
    for kind, body in CELLS:
        if kind == "md":
            continue
        if kind == "file":
            out.append(f"    shutil.copy(r'{MODULES[body]}', '{body}')")
        else:
            out.append(textwrap.indent(body, "    "))
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    (HERE / "fur_good_notebook.ipynb").write_text(json.dumps(to_ipynb(), indent=1, ensure_ascii=False), encoding="utf-8")
    print("wrote", HERE / "fur_good_notebook.ipynb", f"({len(CELLS)} cells)")
    if "--script" in sys.argv:
        target = Path(sys.argv[sys.argv.index("--script") + 1])
        target.write_text(to_script(), encoding="utf-8")
        print("wrote", target)
