"""Which pet should a fan be pointed to when the pet they backed is adopted?

Offline comparison of hand-over rules on the real adoption table. Each trial draws a pool of
pets that are currently listed and a stream of pets that have just been adopted, each with
one monthly fan. Every rule picks one pet from the pool for each fan, in order.

Measured with the real outcome (AdoptionSpeed) and the out-of-fold wait-time prediction, so the
ranking is as imperfect as the deployed model:
  long_stay   share of suggested pets that were in fact not adopted within 100 days
  similarity  how alike the suggested pet is to the one the fan backed (the demo's definition)
  same_species
  distinct    how many different pets received at least one fan (of `n_fans` fans)
  top5_share  share of fans sent to the 5 most-suggested pets

What this cannot show: whether fans accept a suggestion. The data has no fan choices, so
"similar" is our definition, not a measured preference. The pool is drawn in proportion to an
ASSUMED number of days listed per class (the same assumption as src/sim_fundraising.py).

Run:  .venv\\Scripts\\python.exe -I src\\recommend_eval.py
Out:  reports/recommend/{report.md,metrics.json,tradeoff.png}, web/dev/similar_cases.json
"""
from __future__ import annotations

import itertools
import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "reports" / "recommend"

# --- similarity: Python port of web/js/similar.js (parity is tested on synthetic profiles) ---
WEIGHTS = {"species": 3, "age": 1, "breed": 1, "size": 1, "fur": 1, "colours": 1, "gender": 1, "group": 1}
AGE_SPAN = 3.0
FIELDS = ["Type", "Age", "Breed1", "Gender", "Color1", "Color2", "Color3", "MaturitySize", "FurLength", "Quantity"]


def _ordinal(a, b, span):
    return np.where((a > 0) & (b > 0), 1 - np.abs(a - b) / span, 0.5)


def parts(one: dict, pool: dict) -> dict:
    """Parts of the similarity between one profile and every profile in `pool` (dict of arrays)."""
    ca = {int(one[k]) for k in ("Color1", "Color2", "Color3") if one[k] > 0}
    pc = np.stack([pool["Color1"], pool["Color2"], pool["Color3"]], axis=1)
    # distinct non-zero colours per pool row, and how many of them are also in `ca`
    srt = np.sort(pc, axis=1)
    fresh = np.concatenate([np.ones((len(srt), 1), bool), srt[:, 1:] != srt[:, :-1]], axis=1) & (srt > 0)
    n_b = fresh.sum(1)
    both = (fresh & np.isin(srt, list(ca))).sum(1) if ca else np.zeros(len(srt), int)
    either = len(ca) + n_b - both
    same_type = pool["Type"] == one["Type"]
    return {
        "species": same_type.astype(float),
        "age": 1 - np.minimum(1, np.abs(np.log1p(pool["Age"]) - np.log1p(one["Age"])) / AGE_SPAN),
        "breed": (same_type & (pool["Breed1"] > 0) & (pool["Breed1"] == one["Breed1"])).astype(float),
        "size": _ordinal(pool["MaturitySize"], one["MaturitySize"], 3),
        "fur": _ordinal(pool["FurLength"], one["FurLength"], 2),
        "colours": np.where(either > 0, both / np.maximum(either, 1), 0.5),
        "gender": (pool["Gender"] == one["Gender"]).astype(float),
        "group": ((pool["Quantity"] > 1) == (one["Quantity"] > 1)).astype(float),
    }


def similarity(one: dict, pool: dict) -> np.ndarray:
    p = parts(one, pool)
    return sum(WEIGHTS[k] * p[k] for k in WEIGHTS) / sum(WEIGHTS.values())


# --- hand-over rules. `fans` is the number of fans each pool pet has been given so far. ---
def rule_random(ctx):
    return ctx["rng"].random(ctx["n"])


def rule_wait_only(ctx):
    return ctx["es"]


def rule_similar_only(ctx):
    return ctx["sim"]


def rule_old(ctx):
    """The demo's rule before this change: wait group, same species, age, fewer fans."""
    g, p = ctx["grad"], ctx["pool"]
    age_gap = np.abs(np.log1p(p["Age"]) - np.log1p(g["Age"]))
    return 2 * ctx["band"] + (p["Type"] == g["Type"]) + 0.5 * np.maximum(0, 1 - age_gap / 2) - 0.3 * np.log1p(ctx["fans"])


def rule_new(ctx, w_sim=1.5, w_fans=0.3):
    """Wait group, then likeness to the pet the fan chose, then fewer fans."""
    return 2 * ctx["band"] + w_sim * ctx["sim"] - w_fans * np.log1p(ctx["fans"])


def rule_new_no_spread(ctx):
    return rule_new(ctx, w_fans=0.0)


RULES = {
    "Random pet": rule_random,
    "Longest predicted wait only": rule_wait_only,
    "Most similar only": rule_similar_only,
    "Wait group + species and age (demo before)": rule_old,
    "Wait group + similarity, no spreading": rule_new_no_spread,
    "Wait group + similarity + spreading (demo now)": rule_new,
}

# ASSUMED mean days listed by AdoptionSpeed class, used to draw a realistic standing pool.
DAYS_LISTED = np.array([1.0, 4.0, 19.0, 60.0, 200.0])


def load() -> dict:
    oof = pd.read_csv(ROOT / "reports" / "baseline_wait_time" / "oof_lightgbm.csv")
    train = pd.read_csv(ROOT / "data" / "raw" / "adoption" / "train.csv", usecols=["PetID", *FIELDS])
    meta = json.loads((ROOT / "models" / "wait_time_meta.json").read_text(encoding="utf-8"))
    b = meta["bands_expected_speed"]
    df = oof.merge(train, on="PetID")
    es = df["expected_speed"].to_numpy()
    data = {k: df[k].to_numpy() for k in FIELDS}
    data["speed"] = df["AdoptionSpeed"].to_numpy()
    data["es"] = es
    data["band"] = (es >= b["longer_wait_from"]).astype(int) + (es >= b["longest_wait_from"]).astype(int)
    return data


def run(data: dict, n_pool=300, n_fans=100, trials=200, seed=0) -> dict:
    n = len(data["speed"])
    w_pool = DAYS_LISTED[data["speed"]]
    w_pool = w_pool / w_pool.sum()
    adopted = np.flatnonzero(data["speed"] < 4)
    out = {name: {k: [] for k in ("long_stay", "similarity", "same_species", "distinct", "top5_share")} for name in RULES}
    base = []
    for t in range(trials):
        rng = np.random.default_rng(seed + t)
        pool_idx = rng.choice(n, n_pool, replace=False, p=w_pool)
        grad_idx = rng.choice(adopted, n_fans, replace=False)
        pool = {k: v[pool_idx] for k, v in data.items()}
        base.append((pool["speed"] == 4).mean())
        sims = [similarity({k: data[k][g] for k in FIELDS}, pool) for g in grad_idx]
        for name, rule in RULES.items():
            r = np.random.default_rng(10_000 + seed + t)
            fans = np.zeros(n_pool)
            picks = []
            for j, g in enumerate(grad_idx):
                ctx = {"rng": r, "n": n_pool, "pool": pool, "es": pool["es"], "band": pool["band"], "sim": sims[j],
                       "fans": fans, "grad": {k: data[k][g] for k in FIELDS}}
                score = rule(ctx)
                pick = int(np.lexsort((-pool["es"], -score))[0])  # ties: longer predicted wait first
                fans[pick] += 1
                picks.append(pick)
            picks = np.array(picks)
            m = out[name]
            m["long_stay"].append((pool["speed"][picks] == 4).mean())
            m["similarity"].append(np.mean([sims[j][p] for j, p in enumerate(picks)]))
            m["same_species"].append(np.mean(pool["Type"][picks] == data["Type"][grad_idx]))
            m["distinct"].append(len(set(picks.tolist())))
            m["top5_share"].append(np.sort(np.bincount(picks, minlength=n_pool))[-5:].sum() / n_fans)
    summary = {name: {k: {"mean": float(np.mean(v)), "sd": float(np.std(v, ddof=1))} for k, v in m.items()} for name, m in out.items()}
    return {"n_pool": n_pool, "n_fans": n_fans, "trials": trials, "pool_long_stay": float(np.mean(base)), "rules": summary}


def write_cases() -> None:
    """Similarity of every pair of the SYNTHETIC demo pets, for the JavaScript parity test."""
    seed = json.loads((ROOT / "web" / "data" / "seed.json").read_text(encoding="utf-8"))["pets"]
    cases = []
    for a, b in itertools.combinations(seed, 2):
        pool = {k: np.array([b[k]]) for k in FIELDS}
        cases.append({"a": {k: a[k] for k in FIELDS}, "b": {k: b[k] for k in FIELDS},
                      "similarity": float(similarity({k: a[k] for k in FIELDS}, pool)[0])})
    (ROOT / "web" / "dev" / "similar_cases.json").write_text(json.dumps({
        "note": "Pairs of the synthetic demo pets with the similarity computed by src/recommend_eval.py. No competition rows.",
        "cases": cases}, indent=1), encoding="utf-8")


def main(data: dict | None = None, out: Path | None = None, quiet: bool = False) -> None:
    """data: dict of arrays (FIELDS, speed, es, band). Default: the repository's out-of-fold file."""
    OUT = Path(out) if out else globals()["OUT"]
    OUT.mkdir(parents=True, exist_ok=True)
    from_repo = data is None
    data = data or load()
    res = run(data)
    sens = {f"pool {p}, fans {f}": run(data, n_pool=p, n_fans=f, trials=60, seed=500) for p, f in [(100, 100), (1000, 100), (300, 300)]}
    (OUT / "metrics.json").write_text(json.dumps({"main": res, "sensitivity": sens, "weights": WEIGHTS, "days_listed_assumed": DAYS_LISTED.tolist()}, indent=1), encoding="utf-8")
    if from_repo:
        write_cases()  # the parity cases use the synthetic demo pets in the repository

    def table(r):
        rows = ["| Rule | Suggested pet is a real long-stayer | Similarity to the fan's pet | Same species | Different pets given a fan | Fans sent to the top 5 pets |", "|---|---|---|---|---|---|"]
        for name, m in r["rules"].items():
            rows.append(f"| {name} | {m['long_stay']['mean']:.1%} | {m['similarity']['mean']:.2f} | {m['same_species']['mean']:.0%} | {m['distinct']['mean']:.0f} of {r['n_fans']} | {m['top5_share']['mean']:.0%} |")
        return "\n".join(rows)

    md = [
        "# Hand-over suggestions: offline comparison", "",
        "Produced by `src/recommend_eval.py`. Pets and outcomes are the real adoption table; the wait-time prediction is out-of-fold.",
        "",
        f"Each trial: a pool of {res['n_pool']} listed pets, and {res['n_fans']} fans whose pet was just adopted, handled one after another. {res['trials']} trials.",
        f"In the pool, {res['pool_long_stay']:.1%} of pets are real long-stayers (not adopted within 100 days). The pool is drawn in proportion to an assumed number of days listed, so long-stayers pile up in it, as they would on a live site.",
        "", table(res), "",
        "## Reading it", "",
        "- **Long-stayer share** uses the real outcome. A random pick already reaches the pool's share, so the room for improvement is the gap between that share and 100%.",
        "- **Similarity** is the demo's own definition (species, age, breed, size, fur, colours, gender, single or group). The rule that maximises it scores highest by construction. It is not a measured preference: the data has no fan choices.",
        "- **Spread** is the last two columns. A rule that sends every fan to the same few pets leaves the others with nobody.",
        "", "## Other pool sizes (60 trials each)", "",
    ]
    for label, r in sens.items():
        md += [f"**{label}** (pool long-stayer share {r['pool_long_stay']:.1%})", "", table(r), ""]
    md += ["## Limits", "",
           "- No data on whether a fan accepts a suggestion, or whether likeness makes acceptance more likely. That is the first thing to measure in a pilot.",
           "- The pool composition rests on assumed days listed per class (1, 4, 19, 60, 200).",
           "- One fan per adopted pet, and every fan follows the suggestion.",
           "- Similarity uses form fields only. Photos are not compared.", ""]
    (OUT / "report.md").write_text("\n".join(md), encoding="utf-8")

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(7.5, 5))
    for name, m in res["rules"].items():
        ax.scatter(m["similarity"]["mean"], m["long_stay"]["mean"] * 100, s=40 + 4 * m["distinct"]["mean"], alpha=0.75)
        ax.annotate(name, (m["similarity"]["mean"], m["long_stay"]["mean"] * 100), textcoords="offset points", xytext=(6, 6), fontsize=8)
    ax.axhline(res["pool_long_stay"] * 100, color="grey", lw=0.8, ls="--")
    ax.set_xlabel("Similarity to the pet the fan backed (demo's definition)")
    ax.set_ylabel("Suggested pets that were real long-stayers (%)")
    ax.set_title("Hand-over rules: marker size = number of different pets given a fan")
    ax.grid(alpha=0.3)
    fig.tight_layout()
    fig.savefig(OUT / "tradeoff.png", dpi=150)
    if not quiet:
        print((OUT / "report.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
