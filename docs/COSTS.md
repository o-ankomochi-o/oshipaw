# Cost and funds per 1,000 active users: how the Writeup's figures are derived

Every figure here is an estimate. The inputs marked *assumed* have not been measured; the ones marked
*measured* come from this repository.

## Funds from fans

Source: `reports/simulation/fundraising.md`, default assumptions, the demo's feed
("wait band, then photo score + daily shuffle noise"), no pledge transfer.

| Step | Value |
|---|---|
| Simulated traffic | 2,000 profile views a day = 60,000 a month (*assumed*) |
| Simulated fan money | RM82,550 a year = RM6,879 a month |
| Fan money per 1,000 profile views | RM115 |
| Profile views per active user per month | 6 (*assumed*; 3 and 12 give the range) |
| 1,000 active users | 6,000 views, RM690 a month (RM340 to RM1,380) |
| With pledge transfer (RM117,289 a year) | RM980 a month |
| If 0.2% of views convert instead of 1% | about RM140 a month |

The simulation assumes 1% of profile views become a paid support (*assumed*), one-off amounts of
RM3/5/10 and pledges of RM5/10/20. Scaling by traffic is linear because conversion is per view. Sponsor
matches are not included.

## Payment fees

Fee per charge: 3% + RM0.50 (*assumed*, the same figure `src/sim_abuse.py` uses; to be replaced by the
chosen provider's real price list).

| Step | Value |
|---|---|
| One-off share of fan money | 27% of RM690 = RM186, about 39 charges at a mean of RM4.75 |
| Pledge share | 73% = RM502, about 56 charges at a mean of RM9 |
| Fees | 3% x RM690 + RM0.50 x 95 = about RM68, 10% of funds |
| Fee on a single RM3 treat | RM0.59, 20% |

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
