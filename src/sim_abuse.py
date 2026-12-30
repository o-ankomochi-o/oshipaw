"""M4b: how much sponsor money can fake engagement take, under different matching rules?

One simulated month. Honest fans pay through the month; an attacker acts on day 1 (worst case,
because sponsor pools are first come, first served). `Matcher` is a Python port of
`computeMatch` in web/js/matching.js; `--parity` replays a random payment stream through the
real JavaScript with node and compares every match amount.

Run:  .venv\\Scripts\\python.exe -I src\\sim_abuse.py [--parity]
Out:  reports/simulation/abuse.{md,json}, reports/simulation/abuse_capture.png
"""
from __future__ import annotations

import json
import math
import os
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get("SIM_OUT", ROOT / "reports" / "simulation"))
DATA = None  # optional override: dict with arrays speed, es and floats longer_from, longest_from

PET_CAP = 100.0
FAN_CAP = 40.0

# Same rules as the demo; only the pools are scaled up to a month of simulated traffic.
SPONSORS = [
    {"id": "sp-longwait", "rate": 1.0, "bands": ["longest"], "perPaymentCap": 10, "perFanPetMonthlyCap": 20, "perPetMonthlyCap": PET_CAP, "perFanMonthlyCap": FAN_CAP, "pool": 3000},
    {"id": "sp-everyone", "rate": 0.5, "bands": ["longest", "longer", "shorter"], "perPaymentCap": 5, "perFanPetMonthlyCap": 10, "perPetMonthlyCap": PET_CAP, "perFanMonthlyCap": FAN_CAP, "pool": 1500},
]
POOL_TOTAL = sum(s["pool"] for s in SPONSORS)
BANDS = ["shorter", "longer", "longest"]

DESIGNS = {
    "likes": "Counterfactual: sponsor pays RM0.50 per free cheer (1 per account, pet and day)",
    "paid_nocap": "Paid support only, per-payment cap only",
    "paid_fancap": "Paid only + monthly cap per fan and pet (the demo before M4)",
    "paid_petcap": "... + monthly cap per pet (RM100 per sponsor)",
    "paid_allcaps": "... + monthly cap per fan across all pets (RM40 per sponsor; the demo now)",
}
LIKE_RATE = 0.5
FEE_PCT, FEE_FLAT = 0.03, 0.50   # assumed payment processing fee, lost by a self-dealing rescuer
ATTACK_AMOUNT = 10.0

ASSUMPTIONS = [
    ("Sponsors", f"The demo's two sponsors and rules; pools scaled to RM{SPONSORS[0]['pool']:,} and RM{SPONSORS[1]['pool']:,} for the month."),
    ("Honest fans", "600 paid supports in the month from 400 fans to 300 listed pets (popularity ~ 1/rank^0.8); 70% one-off RM3/5/10, 30% monthly RM5/10/20. In the likes design they also send 3,000 free cheers."),
    ("Pets", "Wait bands drawn from the real out-of-fold predictions, weighted by how long each class stays listed."),
    ("Bot farm", "k accounts with no payment method. Can only send free cheers to the attacker's pets."),
    ("Self-dealing ring", "A rescuer with k accounts that can each pay, and j listed pets in the 'longest' band. Money paid to their own pets comes back to them, so a payment costs only the processing fee (3% + RM0.50, assumed). Each account pays RM10 at a time while the match exceeds the fee."),
    ("Timing", "The attacker acts on day 1, before any honest fan."),
    ("Not modelled", "Cost of creating accounts or payment methods, detection, chargebacks, sponsor reaction."),
]


def round2(x: float) -> float:
    return math.floor(x * 100 + 0.5) / 100


class Matcher:
    """Port of computeMatch (web/js/matching.js) plus two optional caps the demo does not have."""

    def __init__(self, sponsors=SPONSORS, fan_pet_cap=True, pet_cap=None, fan_cap=None):
        self.sponsors, self.fan_pet_cap, self.pet_cap, self.fan_cap = sponsors, fan_pet_cap, pet_cap, fan_cap
        self.pool_used = defaultdict(float)
        self.by_fan_pet = defaultdict(float)
        self.by_pet = defaultdict(float)
        self.by_fan = defaultdict(float)

    def preview(self, fan, pet, band, amount, month=0):
        best = (0.0, None)
        for s in self.sponsors:
            if band not in s["bands"]:
                continue
            room = [amount * s["rate"], s["perPaymentCap"], round2(max(0.0, s["pool"] - self.pool_used[s["id"]]))]
            if self.fan_pet_cap:
                room.append(s["perFanPetMonthlyCap"] - self.by_fan_pet[s["id"], fan, pet, month])
            if self.pet_cap is not None:
                room.append(self.pet_cap - self.by_pet[s["id"], pet, month])
            if self.fan_cap is not None:
                room.append(self.fan_cap - self.by_fan[s["id"], fan, month])
            a = round2(max(0.0, min(room)))
            if a > best[0]:
                best = (a, s["id"])
        return best

    def pay(self, fan, pet, band, amount, month=0):
        a, sid = self.preview(fan, pet, band, amount, month)
        if sid:
            self.pool_used[sid] += a
            self.by_fan_pet[sid, fan, pet, month] += a
            self.by_pet[sid, pet, month] += a
            self.by_fan[sid, fan, month] += a
        return a, sid


def make_matcher(design: str) -> Matcher:
    return Matcher(fan_pet_cap=design != "paid_nocap",
                   pet_cap=PET_CAP if design in ("paid_petcap", "paid_allcaps") else None,
                   fan_cap=FAN_CAP if design == "paid_allcaps" else None)


def honest_stream(rng, n_pay=600, n_fans=400, n_pets=300, n_cheers=3000):
    d = DATA
    if d is None:
        oof = pd.read_csv(ROOT / "reports" / "baseline_wait_time" / "oof_lightgbm.csv")
        meta = json.loads((ROOT / "models" / "wait_time_meta.json").read_text(encoding="utf-8"))["bands_expected_speed"]
        d = {"speed": oof["AdoptionSpeed"].to_numpy(), "es": oof["expected_speed"].to_numpy(),
             "longer_from": meta["longer_wait_from"], "longest_from": meta["longest_wait_from"]}
    stay = np.array([1, 4, 19, 60, 200])[d["speed"]]
    idx = rng.choice(len(stay), n_pets, p=stay / stay.sum())
    es = d["es"][idx]
    band = (es >= d["longer_from"]).astype(int) + (es >= d["longest_from"]).astype(int)
    pop = np.arange(1, n_pets + 1) ** -0.8
    pop /= pop.sum()
    monthly = rng.random(n_pay) < 0.3
    a = rng.choice(3, n_pay, p=[0.5, 0.35, 0.15])
    pays = pd.DataFrame({
        "day": np.sort(rng.integers(0, 30, n_pay)),
        "fan": rng.integers(0, n_fans, n_pay),
        "pet": rng.choice(n_pets, n_pay, p=pop),
        "amount": np.where(monthly, np.array([5.0, 10.0, 20.0])[a], np.array([3.0, 5.0, 10.0])[a]),
    })
    pays["band"] = [BANDS[b] for b in band[pays["pet"]]]
    return pays, n_cheers


def run(design: str, attacker: str, k: int, j: int, pays: pd.DataFrame, n_cheers: int) -> dict:
    fee = ATTACK_AMOUNT * FEE_PCT + FEE_FLAT
    att_match = att_fee = att_paid = 0.0
    if design == "likes":
        # every attacker account cheers every attacker pet every day; honest cheers spread evenly over the month
        pool = float(POOL_TOTAL)
        honest = 0.0
        for _ in range(30):
            want = (k * j * LIKE_RATE) if k else 0.0
            got = min(pool, want); pool -= got; att_match += got
            got = min(pool, n_cheers / 30 * LIKE_RATE); pool -= got; honest += got
        return {"attacker_match": att_match, "attacker_fees": 0.0, "attacker_net": att_match, "honest_match": honest}

    m = make_matcher(design)
    if attacker == "ring":
        for acct in range(k):
            for p in range(j):
                while True:
                    a, _ = m.preview(f"x{acct}", f"xp{p}", "longest", ATTACK_AMOUNT)
                    if a <= fee:
                        break
                    m.pay(f"x{acct}", f"xp{p}", "longest", ATTACK_AMOUNT)
                    att_match += a; att_fee += fee; att_paid += ATTACK_AMOUNT
    honest = sum(m.pay(int(r.fan), int(r.pet), r.band, float(r.amount))[0] for r in pays.itertuples())
    return {"attacker_match": att_match, "attacker_fees": att_fee, "attacker_net": att_match - att_fee, "honest_match": honest}


def parity(rng) -> str:
    """Replay a random stream through the real matching.js and compare match amounts."""
    pays, _ = honest_stream(rng, n_pay=1500, n_fans=40, n_pets=25)
    demo = [dict(s, pool=p) for s, p in zip(SPONSORS, (500, 300))]  # small pools so they run dry mid-stream
    m = Matcher(sponsors=demo, pet_cap=PET_CAP, fan_cap=FAN_CAP)
    status = np.where(rng.random(len(pays)) < 0.1, "failed", "paid")
    expected, events = [], []
    for r, st in zip(pays.itertuples(), status):
        month = int(r.day >= 15)  # two calendar months
        at = f"2026-0{3 + month}-{1 + r.day % 15:02d}T12:00:00Z"
        a, sid = m.pay(int(r.fan), int(r.pet), r.band, float(r.amount), month) if st == "paid" else (0.0, None)
        expected.append([a, sid])
        events.append({"fanId": str(r.fan), "petId": str(r.pet), "band": r.band, "amount": float(r.amount), "at": at, "status": st})
    tmp = OUT / "_parity_in.json"
    tmp.write_text(json.dumps({"sponsors": demo, "events": events}), encoding="utf-8")
    res = subprocess.run(["node", str(ROOT / "web" / "dev" / "match_replay.mjs"), str(tmp)], capture_output=True, text=True, check=True)
    tmp.unlink()
    got = json.loads(res.stdout)
    bad = sum(1 for e, g in zip(expected, got) if abs(e[0] - g[0]) > 1e-9 or e[1] != g[1])
    matched = sum(1 for e in expected if e[0] > 0)
    assert len(got) == len(expected)
    return f"{len(expected)} payments replayed through `web/js/matching.js` (two months, 10% failed payments, pools running dry): {matched} matched, {bad} disagreements with the Python port."


def md_table(df: pd.DataFrame) -> str:
    cols = list(df.columns)
    lines = ["| " + " | ".join(cols) + " |", "|" + "|".join("---" for _ in cols) + "|"]
    lines += ["| " + " | ".join(str(v) for v in row) + " |" for row in df.itertuples(index=False)]
    return "\n".join(lines)


def main(parity_check: bool | None = None, quiet: bool = False) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    seeds = range(20)
    rows = []
    for seed in seeds:
        pays, n_cheers = honest_stream(np.random.default_rng(seed))
        for design in DESIGNS:
            rows.append({"seed": seed, "design": design, "attacker": "none", "k": 0, "j": 0, **run(design, "none", 0, 0, pays, n_cheers)})
            for attacker in ("bots", "ring"):
                for k in (1, 10, 100, 1000):
                    for j in (1, 10):
                        rows.append({"seed": seed, "design": design, "attacker": attacker, "k": k, "j": j, **run(design, attacker, k, j, pays, n_cheers)})
    df = pd.DataFrame(rows)
    g = df.groupby(["design", "attacker", "k", "j"], sort=False).mean(numeric_only=True).drop(columns="seed").reset_index()
    base = g[g.attacker == "none"].set_index("design")["honest_match"]
    g["pool_share"] = g.attacker_match / POOL_TOTAL
    g["honest_loss"] = 1 - g.honest_match / g.design.map(base)

    rm = lambda x: f"RM{x:,.0f}"
    t0 = pd.DataFrame({"Matching rule": [DESIGNS[d] for d in base.index], "Honest fans unlock (no attacker)": [rm(v) for v in base.values],
                       "vs per fan-and-pet cap only": [f"{v / base['paid_fancap'] - 1:+.0%}" if d != "likes" else "n/a (different trigger)" for d, v in base.items()]})

    def table(attacker: str, j: int) -> pd.DataFrame:
        out = []
        for d in DESIGNS:
            row = {"Matching rule": DESIGNS[d]}
            for k in (1, 10, 100, 1000):
                r = g[(g.design == d) & (g.attacker == attacker) & (g.k == k) & (g.j == j)].iloc[0]
                row[f"{k:,} account{"s" if k > 1 else ""}"] = f"{rm(r.attacker_net)} ({r.pool_share:.0%} of pools; honest -{r.honest_loss:.0%})" if r.attacker_match > 0 else "RM0"
            out.append(row)
        return pd.DataFrame(out)

    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        fig, axes = plt.subplots(1, 2, figsize=(10, 3.8), sharey=True)
        colors = dict(zip(DESIGNS, ["#888888", "#e0a458", "#c2512f", "#2f5d50", "#1f3b57"]))
        for ax, (attacker, title) in zip(axes, [("bots", "Bot farm (accounts cannot pay), 10 fake pets"), ("ring", "Self-dealing rescuer ring, 10 pets")]):
            for d in DESIGNS:
                r = g[(g.design == d) & (g.attacker == attacker) & (g.j == 10)].sort_values("k")
                ax.plot(r.k, r.pool_share * 100, marker="o", color=colors[d], label=DESIGNS[d].replace("Counterfactual: ", ""))
            ax.set_xscale("log"); ax.set_title(title, fontsize=10); ax.set_xlabel("Accounts controlled by the attacker"); ax.grid(alpha=0.3)
        axes[0].set_ylabel("% of the month's sponsor pools taken")
        axes[1].legend(fontsize=6.5, loc="center left")
        fig.tight_layout(); fig.savefig(OUT / "abuse_capture.png", dpi=150)
        fig_note = "![capture](abuse_capture.png)"
    except ImportError:
        fig_note = "(matplotlib not installed; no figure)"

    par = parity(np.random.default_rng(123)) if (parity_check if parity_check is not None else "--parity" in sys.argv) else "(parity check not run here: it needs node and the repository's web/js/matching.js; in the repository it replays 1,500 payments with 0 disagreements)"
    md = [
        "# M4b. Simulation: can fake engagement drain sponsor money?",
        "",
        "Generated by `src/sim_abuse.py`. **A simulation with assumed attackers and assumed honest traffic.**",
        "",
        "## Assumptions",
        "",
        md_table(pd.DataFrame(ASSUMPTIONS, columns=["Part", "Assumption"])),
        "",
        f"Sponsor pools total RM{POOL_TOTAL:,} for the month. Means over {len(list(seeds))} random honest streams.",
        "",
        "## Rule check against the real code",
        "",
        par,
        "",
        "## What the caps cost honest fans",
        "",
        md_table(t0),
        "",
        "## Bot farm: accounts that cannot pay, 1 fake pet",
        "",
        "Cell: attacker's net gain (share of sponsor pools taken; drop in what honest fans unlock).",
        "",
        md_table(table("bots", 1)),
        "",
        "## Bot farm, 10 fake pets",
        "",
        md_table(table("bots", 10)),
        "",
        "## Self-dealing ring: accounts that can pay, 1 pet",
        "",
        md_table(table("ring", 1)),
        "",
        "## Self-dealing ring, 10 pets",
        "",
        md_table(table("ring", 10)),
        "",
        fig_note,
        "",
    ]
    (OUT / "abuse.md").write_text("\n".join(md), encoding="utf-8")
    (OUT / "abuse.json").write_text(json.dumps(g.to_dict("records"), indent=1), encoding="utf-8")
    if not quiet:
        print("\n".join(md))


if __name__ == "__main__":
    main()
