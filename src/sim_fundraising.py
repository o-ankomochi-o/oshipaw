"""M4a: does putting likely-long-stay pets first raise more money?

An agent-based simulation. Pets are resampled from the real adoption table together with
their out-of-fold wait-time predictions (so the ranking is as imperfect as the real model).
Everything about supporters (traffic, conversion, amounts, churn, how appealing a pet is to
a supporter) is an ASSUMPTION, listed in ASSUMPTIONS below and varied in the sensitivity grid.
The result is therefore a statement of the form "under these assumptions", not a forecast.

Run:  .venv\\Scripts\\python.exe -I src\\sim_fundraising.py
Out:  reports/simulation/fundraising.{md,json}, reports/simulation/fundraising_ratio.png
"""
from __future__ import annotations

import itertools
import json
import os
import sys
import time
from dataclasses import asdict, dataclass, replace
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get("SIM_OUT", ROOT / "reports" / "simulation"))

POLICIES = ["newest", "random", "popular", "photo_only", "wait_photo", "wait_mix", "wait_rotate", "oracle_rotate"]
POLICY_TEXT = {
    "newest": "Newest first (typical listing site)",
    "random": "Random order each day",
    "popular": "Most appealing first (engagement-optimised, knows true appeal)",
    "photo_only": "Photo score only (engagement-optimised, realistic signal)",
    "wait_photo": "Predicted wait band, then photo score (the demo's feed before M4)",
    "wait_mix": "Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4)",
    "wait_rotate": "Predicted wait band, shuffled daily inside a band",
    "oracle_rotate": "True wait class, shuffled daily (upper bound, not achievable)",
    # Learning policies, compared in src/sim_bandit.py. They are not in POLICIES, so the main grid is unchanged.
    "wait_ucb": "Predicted wait band, then a learned support rate (upper confidence bound)",
    "wait_ucb_photo": "Predicted wait band, then a learned support rate that starts from the photo score",
    "wait_ucb_goal": "Same, and pets whose 30-day care goal is covered go to the back of their band",
    "wait_mix_goal": "The demo's feed after M4, and covered pets go to the back of their band",
    "wait_appeal": "Predicted wait band, then true appeal (upper bound for learning, not achievable)",
}
LEARNING = {"wait_ucb", "wait_ucb_photo", "wait_ucb_goal", "wait_mix_goal", "wait_appeal"}


@dataclass(frozen=True)
class Cfg:
    policy: str = "newest"
    transfer: bool = False        # offer to move a monthly pledge when the pet is adopted
    appeal_long: float = 0.8      # supporter conversion multiplier for a never-adopted pet (1 = same as fastest)
    monthly_share: float = 0.3    # share of supports that are monthly pledges
    transfer_accept: float = 0.6  # chance a fan accepts the suggested next pet
    churn: float = 0.08           # chance a pledge is cancelled at each monthly renewal
    gamma: float = 1.0            # position bias: views ~ 1 / rank**gamma
    long_tail_mean: float = 100.0 # mean extra days listed after day 100 for never-adopted pets
    arrivals: float = 30.0        # new pets per day
    views: float = 2000.0         # profile views per day in total
    base_conv: float = 0.01       # support probability per view at appeal 1
    appeal_sigma: float = 0.5     # log-sd of pet-to-pet appeal noise
    photo_corr: float = 0.35      # correlation of the photo score with that noise
    jitter: float = 2.0           # wait_mix only: sd of the daily noise added to the photo score, in photo-score sds
    burn_in: int = 200
    eval_days: int = 365
    seed: int = 0
    # learning policies only (src/sim_bandit.py)
    prior_views: float = 200.0    # weight of the starting guess, in views
    ucb_z: float = 1.0            # how many posterior sds of optimism
    photo_coef: float = 0.15      # starting guess: log support rate rises this much per sd of photo score
    goal_cat: float = 60.0        # assumed 30-day care cost, RM (web/js/goals.js)
    goal_dog: float = 90.0


ASSUMPTIONS = [
    ("Pets", "Resampled with replacement from the 14,993 real profiles; each keeps its real AdoptionSpeed class and its out-of-fold model prediction."),
    ("Days listed", "Class 0: 1 day. Class 1: 1-7. Class 2: 8-30. Class 3: 31-90 (uniform). Class 4 (not adopted by day 100): 100 + exponential(mean 100) days; the data is censored at 100 days, so this tail is assumed."),
    ("Traffic", "2,000 profile views a day in total, the same under every feed order. 30 new pets a day."),
    ("Position bias", "Views of the pet at rank r are proportional to 1/r."),
    ("Conversion", "1% of views become a paid support at appeal 1. Appeal = appeal_long^(class/4) x lognormal noise (sd 0.5). appeal_long < 1 means supporters are less drawn to pets that adopters also pass over; > 1 means an underdog effect."),
    ("Amounts", "One-off RM3/5/10 or monthly RM5/10/20, with probabilities 50/35/15%. 30% of supports are monthly."),
    ("Pledges", "Charged every 30 days while the pet is listed; 8% are cancelled at each renewal. When the pet leaves, the pledge ends, or with the transfer feature 60% of fans move it to the suggested pet."),
    ("Not modelled", "Support does not change adoption speed. Traffic does not react to the feed order. No sponsors. No seasonality."),
]

AMOUNTS_TIP = np.array([3.0, 5.0, 10.0])
AMOUNTS_SUB = np.array([5.0, 10.0, 20.0])
AMOUNT_P = np.array([0.5, 0.35, 0.15])


def load_pets() -> dict:
    oof = pd.read_csv(ROOT / "reports" / "baseline_wait_time" / "oof_lightgbm.csv")
    train = pd.read_csv(ROOT / "data" / "raw" / "adoption" / "train.csv", usecols=["PetID", "Type"])
    meta = json.loads((ROOT / "models" / "wait_time_meta.json").read_text(encoding="utf-8"))
    b = meta["bands_expected_speed"]
    df = oof.merge(train, on="PetID")
    es = df["expected_speed"].to_numpy()
    band = (es >= b["longer_wait_from"]).astype(int) + (es >= b["longest_wait_from"]).astype(int)
    return {"speed": df["AdoptionSpeed"].to_numpy(), "es": es, "band": band, "type": df["Type"].to_numpy()}


def simulate(cfg: Cfg, pets: dict) -> dict:
    rng = np.random.default_rng(cfg.seed)
    days = cfg.burn_in + cfg.eval_days
    per_day = rng.poisson(cfg.arrivals, days)
    n = int(per_day.sum())
    arrive = np.repeat(np.arange(days), per_day)
    src = rng.integers(0, len(pets["speed"]), n)
    speed, es, band, typ = (pets[k][src] for k in ("speed", "es", "band", "type"))

    dur = np.ones(n)
    for cls, (lo, hi) in {1: (1, 7), 2: (8, 30), 3: (31, 90)}.items():
        m = speed == cls
        dur[m] = rng.integers(lo, hi + 1, m.sum())
    m = speed == 4
    dur[m] = 100 + np.ceil(rng.exponential(cfg.long_tail_mean, m.sum()))
    leave = arrive + dur.astype(int)

    z = rng.standard_normal(n)
    appeal = cfg.appeal_long ** (speed / 4.0) * np.exp(cfg.appeal_sigma * z - cfg.appeal_sigma**2 / 2)
    photo = cfg.photo_corr * z + np.sqrt(1 - cfg.photo_corr**2) * rng.standard_normal(n)

    money = np.zeros(n)          # fan money per pet inside the evaluation window
    tips_total = subs_total = 0.0
    n_supports = 0
    cap = 4096
    s_pet = np.zeros(cap, dtype=np.int64)
    s_amt = np.zeros(cap)
    s_start = np.zeros(cap, dtype=np.int64)
    s_on = np.zeros(cap, dtype=bool)
    ns = 0
    sub_days = 0  # active pledge-days in the window
    transfers = 0

    learn = cfg.policy in LEARNING
    if learn:
        n_views = np.zeros(n)     # views and supports each pet has had so far: what a live site would log
        n_sup = np.zeros(n)
        recent = np.zeros(n)      # fan money in the last 30 days
        day_money = []            # (pets, amounts) per day, to roll the 30-day window
        goal = np.where(typ == 2, cfg.goal_cat, cfg.goal_dog)
        seen_views = seen_sup = 0.0

    by_leave = [[] for _ in range(days + 1)]
    for i in np.flatnonzero(leave <= days):
        by_leave[leave[i]].append(i)

    for d in range(days):
        ev = d >= cfg.burn_in
        act = np.flatnonzero((arrive <= d) & (leave > d))

        # 1. pets that left today: end or move their pledges
        gone = by_leave[d]
        if gone and ns:
            hit = np.flatnonzero(s_on[:ns] & np.isin(s_pet[:ns], gone))
            if hit.size:
                if cfg.transfer and act.size:
                    fans = np.bincount(s_pet[:ns][s_on[:ns]], minlength=n)[act].astype(float)
                    accept = rng.random(hit.size) < cfg.transfer_accept
                    for j, ok in zip(hit, accept):
                        if not ok:
                            s_on[j] = False
                            continue
                        score = 2.0 * band[act] + (typ[act] == typ[s_pet[j]]) - 0.3 * np.log1p(fans)
                        k = int(np.argmax(score))
                        s_pet[j] = act[k]
                        fans[k] += 1
                        transfers += ev
                else:
                    s_on[hit] = False

        # 2. renewals
        if ns:
            due = np.flatnonzero(s_on[:ns] & (s_start[:ns] < d) & ((d - s_start[:ns]) % 30 == 0))
            if due.size:
                stay = rng.random(due.size) >= cfg.churn
                s_on[due[~stay]] = False
                paid = due[stay]
                if ev and paid.size:
                    np.add.at(money, s_pet[paid], s_amt[paid])
                    subs_total += float(s_amt[paid].sum())
            if ev:
                sub_days += int(s_on[:ns].sum())

        # 3. today's feed, views and new supports
        if not act.size:
            continue
        tie = rng.random(act.size)
        p = cfg.policy
        if p == "newest":
            order = np.lexsort((tie, -arrive[act]))
        elif p == "random":
            order = np.argsort(tie)
        elif p == "popular":
            order = np.argsort(-appeal[act])
        elif p == "photo_only":
            order = np.argsort(-photo[act])
        elif p == "wait_photo":
            order = np.lexsort((-photo[act], -band[act]))
        elif p == "wait_mix":
            order = np.lexsort((-(photo[act] + cfg.jitter * rng.standard_normal(act.size)), -band[act]))
        elif p == "wait_rotate":
            order = np.lexsort((tie, -band[act]))
        elif p == "oracle_rotate":
            order = np.lexsort((tie, -speed[act]))
        elif p == "wait_appeal":
            order = np.lexsort((-appeal[act], -band[act]))
        elif learn:
            if p == "wait_mix_goal":
                key = photo[act] + cfg.jitter * rng.standard_normal(act.size)
            else:
                # Beta posterior of each pet's support rate; rank by mean + z sd (no randomness needed).
                m0 = (seen_sup + 1.0) / (seen_views + 100.0)  # site-wide rate so far
                if p != "wait_ucb":
                    m0 = m0 * np.exp(cfg.photo_coef * photo[act])
                a = np.minimum(m0, 0.5) * cfg.prior_views + n_sup[act]
                b = (1 - np.minimum(m0, 0.5)) * cfg.prior_views + (n_views[act] - n_sup[act])
                key = a / (a + b) + cfg.ucb_z * np.sqrt(a * b / ((a + b) ** 2 * (a + b + 1)))
            covered = (recent[act] >= goal[act]) if p in ("wait_ucb_goal", "wait_mix_goal") else np.zeros(act.size, bool)
            order = np.lexsort((tie, -key, covered, -band[act]))
        else:
            raise ValueError(p)
        w = np.arange(1, act.size + 1, dtype=float) ** -cfg.gamma
        w /= w.sum()
        ranked = act[order]
        views = rng.poisson(cfg.views * w)
        k = rng.binomial(views, np.minimum(1.0, cfg.base_conv * appeal[ranked]))
        tot = int(k.sum())
        if learn:
            n_views[ranked] += views
            n_sup[ranked] += k
            seen_views += float(views.sum())
            seen_sup += float(k.sum())
            if len(day_money) >= 30:
                old_who, old_amt = day_money.pop(0)
                np.subtract.at(recent, old_who, old_amt)
            if not tot:
                day_money.append((np.zeros(0, np.int64), np.zeros(0)))
        if not tot:
            continue
        who = np.repeat(ranked, k)
        is_sub = rng.random(tot) < cfg.monthly_share
        amt_i = rng.choice(3, tot, p=AMOUNT_P)
        amt = np.where(is_sub, AMOUNTS_SUB[amt_i], AMOUNTS_TIP[amt_i])
        if learn:
            np.add.at(recent, who, amt)
            day_money.append((who, amt))
        if ev:
            np.add.at(money, who, amt)
            tips_total += float(amt[~is_sub].sum())
            subs_total += float(amt[is_sub].sum())
            n_supports += tot
        nsub = int(is_sub.sum())
        if nsub:
            while ns + nsub > cap:
                cap *= 2
                s_pet, s_amt, s_start = (np.resize(a, cap) for a in (s_pet, s_amt, s_start))
                s_on = np.concatenate([s_on, np.zeros(cap - s_on.size, dtype=bool)])
            sl = slice(ns, ns + nsub)
            s_pet[sl], s_amt[sl], s_start[sl], s_on[sl] = who[is_sub], amt[is_sub], d, True
            ns += nsub

    seen = (leave > cfg.burn_in) & (arrive < days)
    long = seen & (speed == 4)
    total = float(money.sum())
    top = np.sort(money[seen])[::-1]
    return {
        "total": total,
        "tips": tips_total,
        "subs": subs_total,
        "supports": n_supports,
        "share_to_long": float(money[long].sum() / total) if total else 0.0,
        "long_zero_frac": float((money[long] == 0).mean()),
        "top1pct_share": float(top[: max(1, top.size // 100)].sum() / total) if total else 0.0,
        "pledge_days": sub_days,
        "transfers": int(transfers),
        "pool_mean": float(((arrive[:, None] <= np.arange(cfg.burn_in, days, 30)) & (leave[:, None] > np.arange(cfg.burn_in, days, 30))).sum(0).mean()),
        "pool_long_share": float(np.mean([(speed[(arrive <= d) & (leave > d)] == 4).mean() for d in range(cfg.burn_in, days, 30)])),
    }


_PETS = None


def _init(pets: dict) -> None:
    global _PETS
    _PETS = pets


def _run(cfg: Cfg) -> dict:
    return {**asdict(cfg), **simulate(cfg, _PETS)}


def md_table(df: pd.DataFrame) -> str:
    cols = list(df.columns)
    lines = ["| " + " | ".join(cols) + " |", "|" + "|".join("---" for _ in cols) + "|"]
    lines += ["| " + " | ".join(str(v) for v in row) + " |" for row in df.itertuples(index=False)]
    return "\n".join(lines)


def main(pets: dict | None = None, n_seeds: int | None = None, quiet: bool = False) -> None:
    """pets: dict of arrays speed / es / band / type (default: the repository's out-of-fold file)."""
    pets = pets or load_pets()
    seeds = range(n_seeds or (2 if "--quick" in sys.argv else 8))
    base = Cfg()
    cfgs: list[Cfg] = []
    # main grid: feed order x transfer x appeal of long-stay pets x share of monthly pledges
    for pol, tr, m, q, s in itertools.product(POLICIES, [False, True], [1.25, 1.0, 0.8, 0.6, 0.4], [0.0, 0.3, 0.6], seeds):
        if q == 0.0 and tr:
            continue  # nothing to transfer
        cfgs.append(replace(base, policy=pol, transfer=tr, appeal_long=m, monthly_share=q, seed=s))
    # one-at-a-time sensitivity around the default
    oat = {"gamma": [0.5, 1.5], "long_tail_mean": [50.0, 200.0], "churn": [0.03, 0.15], "transfer_accept": [0.3, 0.9],
           "views": [500.0, 8000.0], "appeal_sigma": [0.2, 1.0]}
    for key, vals in oat.items():
        for v, pol, tr, s in itertools.product(vals, ["newest", "wait_rotate"], [False, True], seeds):
            cfgs.append(replace(base, policy=pol, transfer=tr, seed=s, **{key: v}))
    cfgs = list(dict.fromkeys(cfgs))

    t0 = time.time()
    with Pool(initializer=_init, initargs=(pets,)) as pool:
        rows = pool.map(_run, cfgs, chunksize=8)
    df = pd.DataFrame(rows)
    print(f"{len(cfgs)} runs in {time.time() - t0:.0f}s")
    OUT.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT / "fundraising_runs.csv", index=False)

    def is_default(d: pd.DataFrame, skip: tuple[str, ...] = ()) -> pd.Series:
        ok = pd.Series(True, index=d.index)
        for k, v in asdict(base).items():
            if k in ("policy", "transfer", "seed") or k in skip:
                continue
            ok &= d[k] == v
        return ok

    grid = df[is_default(df, ("appeal_long", "monthly_share"))]
    ref = grid[(grid.policy == "newest") & (~grid.transfer)].set_index(["appeal_long", "monthly_share", "seed"])["total"]
    grid = grid.assign(ratio=grid.apply(lambda r: r.total / ref[(r.appeal_long, r.monthly_share, r.seed)], axis=1))

    # table 1: default assumptions, every policy
    d0 = grid[(grid.appeal_long == base.appeal_long) & (grid.monthly_share == base.monthly_share)]
    t1 = (d0.groupby(["policy", "transfer"], sort=False)
            .agg(total=("total", "mean"), ratio=("ratio", "mean"), ratio_sd=("ratio", "std"), share_long=("share_to_long", "mean"),
                 long_zero=("long_zero_frac", "mean"), top1=("top1pct_share", "mean"), subs=("subs", "mean")).reset_index())
    t1_out = pd.DataFrame({
        "Feed order": t1.policy.map(POLICY_TEXT),
        "Pledge transfer": np.where(t1.transfer, "yes", "no"),
        "RM per year": t1.total.round(0).astype(int).map("{:,}".format),
        "vs newest-first": [f"{r:.2f} (sd {s:.2f})" for r, s in zip(t1.ratio, t1.ratio_sd)],
        "From pledges": (t1.subs / t1.total).map("{:.0%}".format),
        "Share to never-adopted pets": t1.share_long.map("{:.0%}".format),
        "Never-adopted pets with RM0": t1.long_zero.map("{:.0%}".format),
        "Top 1% of pets take": t1.top1.map("{:.0%}".format),
    })

    # table 2: ratio of wait_rotate (+transfer) to newest (no transfer) over the grid
    def pivot(policy: str, transfer: bool) -> pd.DataFrame:
        g = grid[(grid.policy == policy) & (grid.transfer == transfer)]
        mean = g.pivot_table(index="appeal_long", columns="monthly_share", values="ratio", aggfunc="mean")
        sd = g.pivot_table(index="appeal_long", columns="monthly_share", values="ratio", aggfunc="std")
        out = mean.round(2).astype(str) + " (" + sd.round(2).astype(str) + ")"
        out = out.sort_index(ascending=False).reset_index()
        out.columns = ["Appeal of a never-adopted pet"] + [f"{int(c * 100)}% monthly" for c in mean.columns]
        return out

    # table 3: one-at-a-time
    rows3 = []
    for key, vals in {**{"(default)": [None]}, **oat}.items():
        for v in vals:
            g = df[is_default(df, (key,))] if v is not None else df[is_default(df)]
            if v is not None:
                g = g[g[key] == v]
            r = g[(g.policy == "newest") & (~g.transfer)].set_index("seed")["total"]
            cell = {"Assumption changed": "none" if v is None else f"{key} = {v:g} (default {asdict(base)[key]:g})"}
            for name, tr in [("wait band first, no transfer", False), ("wait band first + transfer", True)]:
                w = g[(g.policy == "wait_rotate") & (g.transfer == tr)].set_index("seed")["total"]
                ratio = (w / r).dropna()
                cell[name] = f"{ratio.mean():.2f} (sd {ratio.std():.2f})"
            w = g[(g.policy == "newest") & (g.transfer)].set_index("seed")["total"]
            cell["newest first + transfer"] = f"{(w / r).mean():.2f}"
            rows3.append(cell)
    t3 = pd.DataFrame(rows3)

    # figure
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        fig, axes = plt.subplots(1, 3, figsize=(12, 3.8), sharey=True)
        style = {"wait_rotate": ("#c2512f", "o"), "wait_photo": ("#e0a458", "s"), "photo_only": ("#2f5d50", "^"), "random": ("#888888", "x")}
        for ax, q in zip(axes, [0.0, 0.3, 0.6]):
            for pol, (color, marker) in style.items():
                g = grid[(grid.policy == pol) & (~grid.transfer) & (grid.monthly_share == q)].groupby("appeal_long")["ratio"].agg(["mean", "std"])
                ax.errorbar(g.index, g["mean"], yerr=g["std"], color=color, marker=marker, capsize=3, label=POLICY_TEXT[pol].split(" (")[0])
            ax.axhline(1, color="black", lw=0.8)
            ax.set_title(f"{int(q * 100)}% of supports are monthly")
            ax.set_xlabel("Supporter appeal of a never-adopted pet\n(1.0 = same as a fast-adopted pet)")
            ax.grid(alpha=0.3)
        axes[0].set_ylabel("Money raised relative to newest-first")
        axes[0].legend(fontsize=7, loc="upper left")
        fig.suptitle("Simulated fan money by feed order (no pledge transfer; bars = sd over seeds)", fontsize=10)
        fig.tight_layout()
        fig.savefig(OUT / "fundraising_ratio.png", dpi=150)
        fig_note = "![ratio](fundraising_ratio.png)"
    except ImportError:
        fig_note = "(matplotlib not installed; no figure)"

    pool_mean, pool_long = df[is_default(df)]["pool_mean"].mean(), df[is_default(df)]["pool_long_share"].mean()
    md = [
        "# M4a. Simulation: does putting likely-long-stay pets first raise more money?",
        "",
        "Generated by `src/sim_fundraising.py`. **This is a simulation built on assumed supporter behaviour, not evidence from real donations.**",
        "Only the pets (adoption class and the model's out-of-fold prediction) come from data.",
        "",
        "## Assumptions",
        "",
        md_table(pd.DataFrame(ASSUMPTIONS, columns=["Part", "Assumption"])),
        "",
        f"With these, about {pool_mean:,.0f} pets are listed at any time and {pool_long:.0%} of them are pets that will not be adopted within 100 days.",
        f"Each cell is the mean over {len(list(seeds))} seeds; one simulated year after a {base.burn_in}-day warm-up.",
        "",
        f"## Default assumptions (appeal {base.appeal_long}, {int(base.monthly_share * 100)}% monthly)",
        "",
        md_table(t1_out),
        "",
        "## Sensitivity: wait band first (shuffled), no transfer, relative to newest-first",
        "",
        md_table(pivot("wait_rotate", False)),
        "",
        "## Sensitivity: wait band first (shuffled) with pledge transfer, relative to newest-first without transfer",
        "",
        md_table(pivot("wait_rotate", True)),
        "",
        "## Sensitivity: newest-first with pledge transfer, relative to newest-first without transfer",
        "",
        md_table(pivot("newest", True)),
        "",
        "## Sensitivity: the demo's feed (wait band, then photo score), no transfer",
        "",
        md_table(pivot("wait_photo", False)),
        "",
        fig_note,
        "",
        "## One assumption changed at a time (ratio to newest-first without transfer)",
        "",
        md_table(t3),
        "",
    ]
    (OUT / "fundraising.md").write_text("\n".join(md), encoding="utf-8")
    (OUT / "fundraising.json").write_text(json.dumps({"base": asdict(base), "default_table": t1.to_dict("records")}, indent=1), encoding="utf-8")
    if not quiet:
        print("\n".join(md))


if __name__ == "__main__":
    main()
