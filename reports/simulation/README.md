# M4. Simulations: summary

Two simulations, both built on **assumed** supporter and attacker behaviour. Only the pets
(real adoption class, real out-of-fold wait-time prediction) and the matching rules (the demo's
own code) are real. Nothing here is evidence from real donations. Full tables and assumptions:
[fundraising.md](fundraising.md), [abuse.md](abuse.md). Reproduce with

    .venv\Scripts\python.exe -I src\sim_fundraising.py     (about 3 minutes, 1,784 runs)
    .venv\Scripts\python.exe -I src\sim_abuse.py --parity  (needs node for the parity check)

## A. Does putting likely-long-stay pets first raise more money?

**Partly, and only through monthly pledges.** Ratios are fan money over one simulated year
relative to a newest-first feed without pledge transfer (mean over 8 seeds, sd in brackets).

| Question | Result |
|---|---|
| One-off support only, long-stay pets equally appealing | 1.00 (0.02). Reordering moves money between pets; it does not create any. |
| One-off only, long-stay pets less appealing (0.8 / 0.4) | 0.95 (0.02) / 0.78 (0.02). Wait-first **loses** money. |
| 30% monthly pledges, appeal 0.8 (default) | 1.15 (0.04). Pledges to pets that stay listed keep being charged. |
| Break-even at 30% monthly | appeal about 0.4: 1.00 (0.03). |
| If never-adopted pets leave sooner (tail mean 50 days instead of 100) | 1.04 (0.04). At 200 days: 1.28 (0.05). The tail is not in the data (censored at 100 days). |
| Pledge transfer at adoption, newest-first | 1.55 (0.02). A bigger lever than the feed order. |
| Wait-first + transfer | 1.62 (0.04). |
| Transfer if only 30% / as many as 90% of fans accept | 1.32 / 2.12 with wait-first. Acceptance is unmeasured. |
| Ordering by photo score alone | 1.52 (0.12). |
| The demo's feed before M4 (wait band, then photo score, fixed) | 1.51 (0.10), the same as photo score alone. |
| The demo's feed now (wait band, then photo score with a daily shuffle) | 1.28 (0.05); with transfer 1.82 (0.06). |

What this means for the product:

1. The honest claim is narrower than "long-stay first raises more". It is: *with recurring
   support, pledges to long-stay pets last longer, worth roughly +15% under the default
   assumptions, and nothing or a loss if support is one-off or long-stay pets convert much worse.*
2. In the demo's original feed the extra money came from the photo ordering, not from the wait band.
   What the wait band changes is **who** gets the money: the share going to pets that are never
   adopted within 100 days rises from 57% (newest-first) to 92%. Note that such pets are already
   73% of what is listed at any time, and a random order gives them 83%.
3. A fixed order inside a band concentrates support: in the demo's original feed the top 1% of pets take
   69% of the money and 69% of never-adopted pets receive nothing (shuffled inside the band: 33%
   and 58%). Shuffling gives up the photo gain (1.51 to 1.15). The demo now adds daily noise of 2 photo-score
   standard deviations inside a band (`FEED_SHUFFLE` in `web/js/feed.js`): 1.28, top 1% take 43%,
   61% of never-adopted pets receive nothing. The setting is a judgment call between total
   money and spread; the simulation shows the trade-off, it does not pick the point.
4. Pledge transfer deserves at least as much attention as ranking, and its acceptance rate is the
   first thing to measure in a pilot.

Limits: traffic is the same under every feed order (a less engaging feed may lose visitors);
support does not speed up adoption; conversion, amounts, churn, position bias and the link between
adoptability and supporter appeal are all assumed; absolute RM figures are meaningless, only the
ratios and their direction under stated assumptions are reported.

## B. Can fake engagement drain sponsor money?

One month, sponsor pools of RM4,500, attacker acts first. The Python port of the matching rule
agrees with `web/js/matching.js` on 1,500 replayed payments (0 disagreements).

| Attack | Sponsor pays per free cheer | Paid only + per fan-and-pet cap (demo before M4) | + per-pet and per-fan monthly caps (demo now) |
|---|---|---|---|
| Bot farm, 100 accounts that cannot pay, 10 fake pets | 91% of pools taken | 0% | 0% |
| Self-dealing rescuer, 10 paying accounts, 1 pet | 3% | 7% (net RM268) | 4% |
| Self-dealing rescuer, 10 paying accounts, 10 pets | 33% | **67% (net RM2,680)** | 18% |
| Self-dealing rescuer, 100 paying accounts, 10 pets | 91% | 100% | 44% |

1. Matching paid support only does what it was meant to do: accounts without a payment method
   unlock nothing, where a like-triggered match loses 91% of the pools to 100 bot accounts.
2. It does **not** stop a rescuer paying their own pets. The money comes back to them, so a RM10
   payment costs only the processing fee (assumed 3% + RM0.50) and unlocks up to RM10. Under the
   demo's rule one account earned about RM27 a month per pet under the rule the demo had before M4, and the per fan-and-pet cap was
   bypassed by listing more pets.
3. Two extra caps (RM100 per pet and RM40 per fan, per sponsor and month), **now in the demo** (`web/js/matching.js`), cut the 10 x 10 case
   from 67% to 18% and cost honest fans about 4% of their matches. They bound the loss by the
   number of pets and accounts, they do not remove it.
4. What caps cannot do and a real deployment needs: payer and payee must not be the same person
   or household (payment-method and payout-account checks), rescuers should be verified groups,
   the number of matched pets per rescuer should be limited, and matches should be released after
   the chargeback window.

Limits: no cost for creating accounts or payment methods, no detection, no chargebacks; the
honest traffic is invented; the attacker's pets are assumed to be in the "longest" band, which a
rescuer can influence because the profile fields are self-reported (not tested here).
