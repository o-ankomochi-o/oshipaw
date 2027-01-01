# Synthetic data in this project

Everything a visitor sees in the demo is synthetic. Nothing was scraped or copied from the live
PetFinder.my site or app, and no rows or photos from the competition datasets are shipped in the
repository or the demo. This page lists every synthetic item, how it is generated, and what is
*not* synthetic.

## Summary

| Item | Where | How it is made | Real inputs |
|---|---|---|---|
| 12 demo pets | `web/data/seed.json` | Profiles written by hand in `SEED_PETS` (`src/build_web_assets.py`) | None. Wait-time probabilities are the real model applied to these invented fields |
| Demo photo scores, 6 dogs | `photoScore` in `web/data/seed.json` | Uniform random number in 28-55, NumPy seed 42 | None |
| Demo cat photos, 15 files | `web/data/photos/` | Photos taken by the project author of other cats (240 x 240 cut-outs, placed on a drawn wall-and-floor background by `src/make_demo_photos.py`), assigned by hand to the 6 synthetic cat profiles by coat colour | The author's own photos. Not from PetFinder.my or the competition data |
| Demo photo scores, 6 cats | `photos[].score` in `web/data/seed.json` | The shipped photo model run on those files by `src/build_web_assets.py`; the highest score is the cover | The author's photos |
| Demo dog pictures | `web/js/avatar.js` | SVG drawn in code from the pet's species and colour fields | None |
| Demo fans, payments, cheers | `seedSupportHistory` in `web/js/store.js` | Fixed arithmetic pattern over the pet index (0-4 fans per pet, amounts RM3/5/10) | None. Sponsor matches come from the real matching rule |
| Demo rescuer accounts | `SEED_ABOUT` in `web/js/demo-content.js` | For each of the 12 invented pets: how it came to the rescuer, health history, character, likes. Written by hand for this prototype, consistent with the profile fields; some parts left empty on purpose. Shown with a "Demo" note | None |
| Demo questions and comments | `SEED_TALK` in `web/js/demo-content.js` | Eight short posts from invented visitors and fans, five with an invented rescuer answer, flagged `synthetic: true` and shown with a "Demo" label | None |
| Demo page views | `DEMO_VIEWS` in `web/js/store.js` | Each demo pet starts with 60 views, a made-up figure, so that its seeded support can be read as a rate by the learned feed order. Views of pages opened in the browser are added to it | None |
| Demo live sessions | `SEED_LIVES`, `SEED_LIVE_QUESTIONS` in `web/js/demo-content.js` | Two invented joint sessions (one past with a recap, one eight days ahead) and three invented questions with votes. No stream link is given, so nothing points at a real channel. Shown with a "Demo" label | None |
| Demo rescuer updates | `SEED_UPDATES` in `web/js/store.js` | Five short texts written by hand for this prototype (no photos or videos), flagged `synthetic: true` and shown with a "Demo" label | None |
| Demo sponsors | `SPONSORS` in `web/js/matching.js` | Two invented companies with invented budgets and rules | None |
| Fan-page text | `web/js/bio.js` | Fixed sentence templates filled from the form fields; no language model | The fields the rescuer entered |
| Browser-vs-Python test profiles | `web/dev/cases.json` | 200 random field combinations (`random_records`, seed 42) plus the 12 demo pets | None. Expected outputs are the real models applied to them |
| Photo test image | `photo.formula` in `web/dev/cases.json` | `x[c][i][j] = ((i*7 + j*13 + c*29) % 256) / 255` | None |
| Simulated supporters | `src/sim_fundraising.py` | Agent-based simulation, see below | Adoption class and out-of-fold prediction of real profiles |
| Simulated honest fans and attackers | `src/sim_abuse.py` | Random payment streams and scripted attackers, see below | Wait groups from real out-of-fold predictions |

## Demo pets

`SEED_PETS` in `src/build_web_assets.py` is a hand-written list of 12 profiles (name, species, age,
breed code, colours, size, health fields, fee, state). They are not real animals and were not taken
from any listing. The build script fills defaults, runs the exported wait-time model on them and
stores the five class probabilities, so the wait group shown in the demo is a real model output for
an invented profile.

Demo dogs have no photographs. Their pictures are SVG illustrations generated in the browser, and
their `photoScore` is a random placeholder.

Demo cats are shown with real photographs so that the photo model can be seen at work without
uploading anything. The photographs are the project author's own pictures of other cats. They are
not the animals described by the synthetic profiles (a profile may say "kitten" next to a photo of
an adult cat), and the fan page says so under "How this page was made". Each cat's `PhotoAmt` field
is set to its number of photos, so its wait-time probabilities are the model's output for that count.
The scores were computed offline with bilinear resizing; the browser resizes a little differently,
so a score recomputed there differs by up to about one point; the cover chosen is the same for all six cats. Profiles a user registers are stored in that browser only (IndexedDB).

## Demo support history and sponsors

So that fan pages are not empty, the demo seeds a few payments and cheers from made-up fans
(`demo-fan-0` ... `demo-fan-8`). They follow a fixed formula on the pet's index, are flagged
`synthetic: true` in the ledger, and their sponsor matches are computed by the same `computeMatch`
function the live checkout uses. The two sponsors ("Kibble & Co. (demo sponsor)", "Whisker Works
(demo sponsor)") are invented; no real company is involved and no money moves. Payments are mock
payments: no card details are requested and no payment provider is contacted.

## Rescuer updates and named treats

The demo seeds five text-only updates on four demo pets so the feature is visible; they describe
invented everyday moments of invented pets. Updates a user posts (text, one photo or one short
video) stay in that browser and are shown exactly as written; no model reads or rewrites them.
The treat menu (`GIFTS` in `web/js/updates.js`: a lick treat, playtime with a wand toy, a chew
treat, a game of fetch, a special dinner) only names what a one-off gift is for. Nothing is sold,
stocked or shipped, and the prices are invented.

## Fan-page text

`web/js/bio.js` writes the first-person introduction from templates. It only restates fields the
rescuer entered (name, species, age, breed, colours, size, vaccination and similar). It does not
invent medical history, temperament or backstory, it is generated once at registration and stored,
and the page labels it as generated automatically from the profile fields.

## Fundraising simulation (`src/sim_fundraising.py`)

Real: each simulated pet is drawn with replacement from the 14,993 competition profiles and keeps
its real `AdoptionSpeed` class, its species and the wait-time model's out-of-fold prediction.

Synthetic, with the default values (all varied in `reports/simulation/fundraising.md`):

- arrivals: Poisson, 30 new pets a day;
- days listed: class 0: 1 day; class 1: 1-7; class 2: 8-30; class 3: 31-90 (uniform);
  class 4: 100 + exponential with mean 100 days (the data is censored at 100 days);
- traffic: 2,000 profile views a day, shared between listed pets in proportion to 1/rank;
- conversion: 1% of views at appeal 1; appeal = `appeal_long^(class/4)` x lognormal noise (sd 0.5);
- photo score: standard normal, correlated 0.35 with the appeal noise;
- amounts: one-off RM3/5/10 or monthly RM5/10/20 with probabilities 50/35/15%; 30% monthly;
- pledges: charged every 30 days, 8% cancelled at each renewal, ended when the pet leaves unless the
  fan accepts a transfer (60%).

Random numbers come from `numpy.random.default_rng(seed)` with seeds 0-7; the run is reproducible.

## Abuse simulation (`src/sim_abuse.py`)

Real: the matching rule (a Python port of `web/js/matching.js`, checked by replaying 1,500 payments
through the JavaScript) and the mix of wait groups (from real out-of-fold predictions).

Synthetic: 600 honest payments in a month from 400 fans to 300 pets (popularity ~ 1/rank^0.8,
same amount distribution as above), 3,000 honest free cheers, sponsor pools of RM3,000 and RM1,500,
a payment fee of 3% + RM0.50, and scripted attackers (a bot farm that cannot pay; a rescuer with
several paying accounts and several pets) who act on the first day. Seeds 0-19.

## What is not synthetic

- The two trained models (`models/*.onnx`) are fitted on the competition data and contain learned
  parameters, not rows. `wait_time_meta.json` holds the frequency of each breed and state code in the
  training data (aggregate counts), which the model needs as an input.
- The breed, colour and state names in `web/data/labels.json` are the public names for the codes used
  by the competition data (a subset of common breeds).
- All validation numbers in `reports/` come from the real competition data.
