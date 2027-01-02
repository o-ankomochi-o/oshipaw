"""Should the feed learn which pets people respond to?

Adds learning feed orders to the M4 fundraising simulation (src/sim_fundraising.py) and compares
them with the demo's current order. Same pets, same assumptions about supporters, same seeds.

A learning order keeps the wait-time model's groups and, inside a group, ranks pets by an upper
confidence bound on their support rate (supports per view), learned from the site's own log.
Renewals of monthly pledges are not counted towards the 30-day care goal here; only new support is.

Run:  .venv\\Scripts\\python.exe -I src\\sim_bandit.py
Out:  reports/simulation/bandit.{md,json}
"""
from __future__ import annotations

import itertools
import json
import sys
import time
from dataclasses import asdict, replace
from multiprocessing import Pool
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sim_fundraising import OUT, POLICY_TEXT, Cfg, _init, _run, load_pets, md_table

ORDERS = ["newest", "wait_photo", "wait_mix", "wait_mix_goal", "wait_ucb", "wait_ucb_photo", "wait_ucb_goal", "wait_appeal"]
SEEDS = range(8)
VARIANTS = {
    "default": {},
    "photo score tells nothing (photo_corr 0)": {"photo_corr": 0.0},
    "pets differ more in appeal (appeal_sigma 1.0)": {"appeal_sigma": 1.0},
    "a quarter of the traffic (views 500)": {"views": 500.0},
    "four times the traffic (views 8000)": {"views": 8000.0},
    "more optimism (ucb_z 2)": {"ucb_z": 2.0},
}


def main(pets: dict | None = None, variants: list[str] | None = None, quiet: bool = False) -> None:
    """pets: dict of arrays speed / es / band / type (default: the repository's out-of-fold file)."""
    pets = pets or load_pets()
    chosen = {k: v for k, v in VARIANTS.items() if variants is None or k in variants}
    base = Cfg()
    cfgs = []
    for (label, over), pol, tr, s in itertools.product(chosen.items(), ORDERS, [False, True], SEEDS):
        cfgs.append((label, replace(base, policy=pol, transfer=tr, seed=s, **over)))
    t0 = time.time()
    with Pool(initializer=_init, initargs=(pets,)) as pool:
        rows = pool.map(_run, [c for _, c in cfgs], chunksize=4)
    df = pd.DataFrame(rows)
    df["variant"] = [label for label, _ in cfgs]
    if not quiet:
        print(f"{len(cfgs)} runs in {time.time() - t0:.0f}s")

    ref = df[(df.policy == "newest") & (~df.transfer)].set_index(["variant", "seed"])["total"]
    df["ratio"] = [r.total / ref[(r.variant, r.seed)] for r in df.itertuples()]
    cur = df[df.policy == "wait_mix"].set_index(["variant", "transfer", "seed"])["total"]
    df["vs_current"] = [r.total / cur[(r.variant, r.transfer, r.seed)] for r in df.itertuples()]

    def table(d: pd.DataFrame) -> str:
        g = (d.groupby(["policy", "transfer"], sort=False)
               .agg(total=("total", "mean"), ratio=("ratio", "mean"), vs=("vs_current", "mean"), vs_sd=("vs_current", "std"),
                    share=("share_to_long", "mean"), zero=("long_zero_frac", "mean"), top=("top1pct_share", "mean")).reset_index())
        return md_table(pd.DataFrame({
            "Feed order": g.policy.map(POLICY_TEXT),
            "Pledge transfer": ["yes" if t else "no" for t in g.transfer],
            "RM per year": g.total.round(0).astype(int).map("{:,}".format),
            "vs newest-first": g.ratio.map("{:.2f}".format),
            "vs the demo's current feed": [f"{a:.2f} (sd {b:.2f})" for a, b in zip(g.vs, g.vs_sd)],
            "Share to never-adopted pets": g.share.map("{:.0%}".format),
            "Never-adopted pets with RM0": g.zero.map("{:.0%}".format),
            "Top 1% of pets take": g.top.map("{:.0%}".format),
        }))

    md = ["# Learning feed orders: simulation", "",
          "Produced by `src/sim_bandit.py` on top of the M4 simulation. Everything about supporters is assumed",
          "(see `fundraising.md`); pets keep their real adoption class and out-of-fold wait prediction. 8 seeds per row.", "",
          "A learning order keeps the wait groups. Inside a group it ranks by an upper confidence bound on each pet's",
          "support rate, from the views and supports logged so far. `goal` variants move a pet to the back of its group",
          "while new support in the last 30 days covers its assumed care cost (RM60 cat, RM90 dog).", "",
          "## Default assumptions", "", table(df[df.variant == "default"]), ""]
    for label in list(chosen)[1:]:
        md += [f"## {label}", "", table(df[df.variant == label]), ""]
    md += ["## Limits", "",
           "- The simulated world is stationary: a pet's appeal never changes, which flatters any learner.",
           "- Views follow rank only (position bias 1/rank), so a pet at the bottom of a long group is barely seen.",
           "- The photo-score start uses an assumed strength (0.15 per sd); a live site would have to fit it.",
           "- Care goals use two assumed figures and count new support only, not pledge renewals.", ""]
    (OUT / "bandit.md").write_text("\n".join(md), encoding="utf-8")
    keep = ["variant", "policy", "transfer", "seed", "total", "ratio", "vs_current", "share_to_long", "long_zero_frac", "top1pct_share"]
    (OUT / "bandit.json").write_text(json.dumps({"base": asdict(base), "variants": chosen,
        "summary": df[keep].groupby(["variant", "policy", "transfer"], sort=False).mean(numeric_only=True).drop(columns="seed").reset_index().to_dict("records")}, indent=1), encoding="utf-8")
    if not quiet:
        print(table(df[df.variant == "default"]))


if __name__ == "__main__":
    main()
