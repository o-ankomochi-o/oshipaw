# OshiPaw: fan pages for the pets who wait longest

Entry for the Kaggle hackathon **PetFinder.my - AI Fur Good**.

A rescuer registers a pet once. The site turns the profile into a fan page; visitors back a pet they
like with a small monthly amount or a one-off "treat". Pets that are likely to wait longest are shown
first, sponsors add money to paid support only, and when a pet is adopted its monthly fans are offered
another pet who is still waiting. Rescuers post short updates (text, a photo or a video clip); one
thank-you update answers every fan who gave since the last one, so fans see what their treat did
without the shelter filming a clip per payment.

Live demo: https://o-ankomochi-o.github.io/oshipaw/

Status: a working demo with **mock payments**. Fundraising is purely digital (no goods, no shipping).
No card details are requested and no payment provider is contacted. Demo pets, fans and sponsors are
synthetic: see [docs/SYNTHETIC_DATA.md](docs/SYNTHETIC_DATA.md).

## What the machine learning does

| Part | Trained on | Used for | Result (out-of-fold) |
|---|---|---|---|
| Wait-time model (LightGBM, form fields only) | Adoption Prediction, 14,993 profiles | Feed order: likely long-stayers first | AUC 0.737 for "not adopted after 100 days"; 63% of the top-ranked 10% are long-stay pets (28% overall) |
| Photo-appeal model (frozen MobileNetV3-Large + linear layer) | Pawpularity, 9,912 photos | Cover photo among a pet's own photos; order inside a wait group | Rank correlation 0.34; orders two photos correctly 62% of the time |
| Fundraising simulation | Model predictions + stated assumptions | Does "long-stayers first" raise more? | Only with monthly pledges (about +15% under default assumptions); pledge transfer matters more |
| Abuse simulation | The demo's matching rule + stated assumptions | Can fake engagement drain sponsor money? | Paid-only matching stops bots; self-dealing is reduced by caps, not removed |

Validation is grouped (no rescuer and no duplicated photo on both sides of a split), every model is
compared with trivial baselines, and each report lists what the model gets wrong. Details:

- [reports/baseline_wait_time/report.md](reports/baseline_wait_time/report.md): baselines, grouped vs ungrouped split, error analysis
- [reports/wait_time_m1/report.md](reports/wait_time_m1/report.md): which inputs are needed, calibration, the three groups shown on a page
- [reports/photo_appeal/report.md](reports/photo_appeal/report.md): five photo models compared
- [reports/simulation/README.md](reports/simulation/README.md): both simulations, with assumptions and limits

The same analysis runs end to end as a Kaggle notebook, built from this repository's files by
`kaggle_kernels/fur_good_notebook/build_notebook.py`.

## Why it costs almost nothing to run

Both models are small ONNX files (5.8 MB and 11.9 MB) that run in the visitor's browser with
onnxruntime-web. The site is static files, there is no server-side inference and no language-model
API: fan-page text comes from fixed templates. In this demo, profiles and support are stored in the
visitor's own browser (IndexedDB), so nothing is shared between visitors; a real deployment needs a
small database and a payment provider.

## Repository layout

```
src/                      training, export and simulation scripts (Python)
kaggle_kernels/           code that runs on Kaggle (photo model, public notebook builder)
models/                   exported ONNX models and their metadata
reports/                  generated validation and simulation reports
web/                      the demo: static HTML/CSS/JS, models, vendored onnxruntime-web
web/dev/                  unit tests for the rules, browser-vs-Python parity page
docs/SYNTHETIC_DATA.md    every synthetic item and how it is generated
```

## Run the demo

```
python -m http.server 8765 --bind 127.0.0.1
```

then open `http://localhost:8765/web/index.html`. `http://localhost:8765/web/dev/parity.html` checks
that the browser reproduces the Python models on 212 synthetic profiles.

Tests for the matching, feed and update rules (Node 20+):

```
node --test web/dev/matching.test.mjs web/dev/feed.test.mjs web/dev/updates.test.mjs
```

## Reproduce the models and reports

Requirements: Python 3.12 with numpy, pandas, scikit-learn, lightgbm, torch, torchvision, onnx,
onnxmltools, skl2onnx, onnxruntime, matplotlib; Node 20+ for the web runtime and tests.

1. Join the competition on Kaggle and download its data. The scripts expect
   `data/raw/adoption/train.csv` (Adoption Prediction) and
   `data/raw/extracted/petfinder-pawpularity-score/` (Pawpularity `train.csv` and `train/`).
   The data is not in this repository and must not be redistributed.
2. Wait-time model:
   ```
   python src/baseline_wait_time.py --train data/raw/adoption/train.csv --out reports/baseline_wait_time
   python src/wait_time_m1.py --train data/raw/adoption/train.csv --out reports/wait_time_m1
   python src/export_wait_time_onnx.py --train data/raw/adoption/train.csv --out models
   ```
3. Photo model: `kaggle_kernels/photo_appeal/photo_appeal.py` (validation, GPU recommended), then
   ```
   python src/export_photo_appeal_onnx.py --data data/raw/extracted/petfinder-pawpularity-score --out models
   ```
4. Web assets: `npm install` in `web/`, then `python src/build_web_assets.py`.
5. Simulations:
   ```
   python src/sim_fundraising.py
   python src/sim_abuse.py --parity
   ```

## Limits

- The wait-time ranking is useful, not sharp, and comes from 2018 listings in Malaysia. Pages show
  one of three groups, never a number of days.
- The photo model's signal is modest, it was trained to compare photos of different pets, and it has
  a simple guard against images without a dog or cat (the ImageNet classes of the same network; see
  `reports/photo_appeal/animal_check.md`), checked only on a few artificial pictures without animals.
- The fundraising and abuse results are simulations built on assumed behaviour, not evidence from
  real donations.
- The demo has no accounts: anyone can mark a pet as adopted, and a rescuer could support their own
  pet. A real service needs identity checks for rescuers and for payer versus recipient.

## Data and rules

- Only the competition's datasets are used, for non-commercial purposes. No competition rows or
  photos are in this repository or in the demo. The cat photos in the demo are the author's own.
- Nothing was scraped, crawled or copied from the live PetFinder.my site or app.
- No API keys or passwords are needed or stored anywhere in this project.

## Licence

- Code: MIT, see [LICENSE](LICENSE).
- Documents (this README, `docs/`, `reports/`): CC BY 4.0.
- Photos in `web/data/photos/`: taken by the project author, who keeps the copyright. They are
  included for this demo and are not covered by the MIT or CC BY licences above.
- `web/vendor/ort` is onnxruntime-web, MIT licence, copyright Microsoft Corporation.
- The ONNX models and their metadata (`models/`, `web/models/`) were trained on, and summarise, the
  competition's datasets, which are provided for non-commercial use. They contain no dataset rows or
  photos. Anyone reusing the models should follow the competition's data terms; the MIT licence
  covers the code, not rights in that data.
