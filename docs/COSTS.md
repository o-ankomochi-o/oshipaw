# Cost and funds per 1,000 active users: how the Writeup's figures are derived

Every figure here is an estimate. The inputs marked *assumed* have not been measured; the ones marked
*measured* come from this repository.

## Funds from fans

Source: `reports/simulation/fundraising.md`, default assumptions, the demo's feed
("wait band, then photo score + daily shuffle noise"), no pledge transfer.

| Step | Value |
|---|---|
| Simulated traffic | 2,000 profile views a day = 60,000 a month (*assumed*) |
| Simulated fan money, 1% of views convert | RM82,550 a year = RM6,879 a month = RM115 per 1,000 views |
| Profile views per active user per month | 6 (*assumed*), so 1,000 active users = 6,000 views |

The conversion rate has not been measured. The simulation's default (1% of views) would mean
roughly 60 paid supports a month from 1,000 active users, which may be optimistic, so the Writeup
uses half of it as the central case. Scaling by conversion and by traffic is linear because
conversion is per view.

| Case | Views that convert | Funds per month | Charges (one-off + pledge) |
|---|---|---|---|
| Low | 0.2% | RM138 | 8 + 11 = 19 |
| Central | 0.5% | RM344 | 20 + 28 = 47 |
| High (simulation default) | 1% | RM688 | 39 + 56 = 95 |

Charges assume the simulation's split (27% of fan money one-off at a mean of RM4.75, 73% pledges at a
mean of RM9). With pledge transfer the simulated total is 1.42 times higher (RM117,289 a year).
Sponsor matches are not included.

## Payment fees

Price list: Stripe Malaysia, public pricing page (stripe.com/en-my/pricing), read on 30 December
2026: **3% + MYR 1.00** per successful card charge or bank transaction, and **0.7%** of subscription
volume for recurring billing. Other providers and local bank-transfer gateways were not checked and
may be cheaper. Payout fees to rescuers are not included.

| One payment | Fee | Share lost |
|---|---|---|
| RM3 treat | RM1.09 | 36% |
| RM5 treat | RM1.15 | 23% |
| RM10 treat | RM1.30 | 13% |
| RM5 pledge | RM1.18 | 24% |
| RM10 pledge | RM1.37 | 14% |
| RM20 pledge | RM1.74 | 9% |
| RM20 prepaid top-up | RM1.60 | 8% |

| Case | One charge per payment | RM20 prepaid top-ups |
|---|---|---|
| Low, RM138 | RM24 (17%) | RM11 (8%) |
| Central, RM344 | RM60 (17%) | RM28 (8%) |
| High, RM688 | RM119 (17%) | RM55 (8%) |

The flat RM1.00 dominates at these amounts, which is why the Writeup recommends a prepaid top-up or
one combined charge per fan each month. Neither is built in the demo.

`src/sim_abuse.py` was written before this check and uses 3% + RM0.50 as the fee a self-dealing
rescuer loses. The real fee is higher, which makes that attack slightly less profitable than the
report says; the shares of the sponsor budget taken are what the Writeup quotes.

## Hosting and inference

| Item | Value |
|---|---|
| Model inference | None on a server. Both ONNX models run in the browser (*measured*: the demo makes no inference request). |
| Files served on a first visit | 32.7 MB raw, 15.7 MB with gzip (*measured* over `web/`, excluding `web/dev` and `node_modules`) |
| Transfer for 1,000 first visits | about 16 GB (33 GB if the host does not compress); later visits use the browser cache |
| Static hosting | Usually inside a free tier; at an *assumed* US$0.10 per GB, US$1.6 to US$3.3 |
| Database, payment webhooks, media storage | Not built. *Assumed* US$5 to 25 a month at this size, mostly fixed rather than per user. |

Not covered: staff time, identity checks for rescuers, chargebacks, and storage growth from video
updates (each clip is capped at 15 MB and 30 seconds).
