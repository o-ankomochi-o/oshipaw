# OshiPaw: fan pages for the pets who wait longest

*Back one shelter pet like a fan, from RM3. The pets least likely to be adopted are shown first, and both models run in the visitor's browser.*

<!-- Draft for the Kaggle Writeup. Limit: 1,500 words. Items marked TODO are not done yet. -->

## The problem

A "Donate now" button asks people to fund an organisation. People who cannot adopt would rather follow one animal: see it, root for it, and hear back. In Japanese fan culture that is *oshi*, the one you back. OshiPaw gives every listed pet a fan page and turns that attachment into small recurring payments, with most attention going to the pets that will sit in a shelter longest and cost the most to keep.

## What it does

1. **Register.** A rescuer fills in the usual profile form and adds photos.
2. **Fan page, generated once.** The photo model picks the cover photo. The wait-time model places the pet in one of three groups (shorter, longer, longest expected wait). A first-person introduction is built from templates using only the facts in the form, is labelled as generated, and never invents medical history or a backstory.
3. **Feed.** Longest-wait group first; inside a group, by photo score with a daily shuffle so the same few pets do not take everything.
4. **Back a pet.** A monthly pledge (RM5/10/20) or a one-off named treat (RM3 to RM10, such as "a lick treat" or "a game of fetch"). The treat is a label on a donation: nothing is bought or shipped.
5. **Sponsor matching.** Sponsors add money to *paid* support only, never to free likes.
6. **News back.** Rescuers post short updates (text, a photo, or a clip of up to 30 seconds). One thank-you post answers every fan who gave since the last one, so staff do not film a clip per payment.
7. **Graduation.** When a pet is adopted, its fans are told and offered a transfer of their pledge to a suggested pet that is still waiting.

## Who pays, and how money reaches rescuers

- **Fans** pay pledges and treats. **Sponsors** (pet-food brands, clinics) commit a monthly budget that is released as matches.
- **Intended path:** fan to payment provider to PetFinder.my, which pays out to the verified shelter or rescuer who listed the pet. Running payouts through PetFinder.my puts rescuer verification and the payer-is-not-payee check in one place. The sponsor's match is released from its committed budget to the same pet.
- **Simulated in the demo:** all payments (no card details are asked for, no provider is contacted), sponsor budgets and rules, pledge renewals (a demo clock can be advanced), and payouts. Demo pets, fans, sponsors and updates are synthetic and documented in the repository. There are no accounts; the demo keeps data in the visitor's own browser.

## The models, and how they were validated

Everything below is in the attached Notebook, which runs end to end on CPU.

**Wait-time model.** LightGBM on form fields only, trained on 14,993 Adoption Prediction profiles. It is judged as a ranking, because the product only needs an order. Validation is 5-fold, grouped by rescuer, so no rescuer is on both sides of a split.

| Model | AUC, "not adopted after 100 days" | Long-stay pets in the top 10% |
|---|---|---|
| Random order | 0.511 | 30.5% |
| Age only | 0.643 | 38.2% |
| Logistic regression | 0.720 | 60.7% |
| LightGBM (deployed) | 0.736 ± 0.010 | 63.4% |
| LightGBM, split ignoring rescuers | 0.763 | 69.1% |

- The last row is what a careless split would have reported. We report 0.736.
- Adding description length or description text changed AUC by 0.002 or less, inside fold-to-fold noise, so the deployed model needs no text and no language model.
- Share not adopted after 100 days by group: 14%, 32% and 56% (28% overall). Pages show the group, never a number of days.
- After Platt scaling the over-estimate in the top decile falls from 0.089 to 0.011.

**Photo-appeal model.** Frozen ImageNet MobileNetV3-Large embeddings plus a ridge layer, trained on 9,912 Pawpularity photos, with duplicate photos kept in one fold.

| Model | Rank correlation | Pairs ordered correctly |
|---|---|---|
| Mean | 0.00 | 50.0% |
| Photo metadata flags | 0.03 | 42.4% |
| Flags + simple image statistics | 0.08 | 52.7% |
| Frozen embeddings + ridge (deployed) | 0.34 | 62.0% |
| Fine-tuned network (GPU run) | 0.31 | 60.8% |

When two photos differ by 20 points or more it orders them correctly 70% of the time. The simpler model beat the fine-tuned one, so we ship the simpler one.

**What the models get wrong.** About a quarter of long-stay pets fall in the bottom half of the ranking and look like any other pet on the form. Rescuers with a single listing are under-estimated by about 0.11. The data is from 2018. The photo signal is modest, and there is no guard against a photo with no animal in it.

**Browser parity.** Both models are exported to ONNX (5.8 MB and 11.9 MB) and reproduce the Python predictions on 212 synthetic profiles.

## Does "longest wait first" raise more money?

We could not measure this, so we simulated it and report the result with its limits. Pets keep their real adoption class and out-of-fold prediction; supporter behaviour is assumed. Figures are fan money over a simulated year relative to a newest-first feed.

| Setting | Ratio |
|---|---|
| One-off support only | 0.95 to 1.00 |
| 30% of supports are monthly pledges | 1.15 |
| OshiPaw's feed (wait group, photo score, daily shuffle) | 1.28 |
| Pledge transfer at adoption, newest-first feed | 1.55 |
| OshiPaw's feed with pledge transfer | 1.82 |

The honest claim is narrower than our starting idea. Reordering alone moves money between pets without creating any. The gain comes from pledges, which last longer on pets that stay listed, and **pledge transfer is a bigger lever than ranking**. What the ranking clearly changes is who is funded: the share going to pets not adopted within 100 days rises from 57% to 92%. Transfer acceptance (assumed 60%) is the first thing to measure in a pilot.

## Bots and abuse

A second simulation replays attacks against the demo's own matching rule (the Python port agrees with the JavaScript on 1,500 payments).

- If sponsors paid per free like, 100 bot accounts would take 91% of the budget. Matching paid support only: 0%.
- Paid-only matching does not stop a rescuer paying their own pets. Ten paying accounts and ten pets took 67% of the budget. We added monthly caps per pet and per fan, which cut this to 18% and cost honest fans about 4% of their matches.
- Caps bound the loss; they do not remove it. A real deployment needs verified rescuers, payer-is-not-payee checks, and matches released after the chargeback window.

## Cost per 1,000 active users

| Per month, 1,000 active users | Estimate | Basis |
|---|---|---|
| Model inference | US$0 | Runs in the browser; no server, no paid API |
| Static hosting | US$0 to 3 | Measured first load 15.7 MB compressed, cached afterwards; about 16 GB a month |
| Database, payment webhooks, media storage | US$5 to 25 | Not built; our estimate, not a quote |
| **Funds from fans** | **about RM345** (RM140 to RM690) | Simulation scaled to 6 profile views per user; 0.5% of views convert (0.2% to 1%) |
| Payment fees, one charge per payment | about RM60 (17% of funds) | Stripe Malaysia list price: 3% + RM1.00 per charge, plus 0.7% on subscriptions |
| Payment fees, RM20 prepaid top-ups | about RM28 (8%) | Same price list; top-ups are not built |

Fan-page text is generated once from templates, so there is no per-view cost. **The largest cost is the payment fee, not computing.** At list price a RM3 treat loses 36% and a RM10 pledge 14%, so a real deployment should take a prepaid top-up, or one combined charge per fan each month, rather than charge each small gift. The conversion rate is unmeasured; our central case is half the simulation's default. In the low case the fixed backend would take a large share of RM140, so the system makes most sense on PetFinder.my's existing accounts and storage. Sponsor matches are extra and not counted.

## Limitations

- Fundraising and abuse results are simulations on assumed behaviour, not evidence from real donations.
- Traffic is held fixed across feed orders; a less engaging feed could lose visitors.
- The demo has no accounts, shared database or real payments.
- Group placement relies on self-reported form fields, which a dishonest rescuer could tune.

## Links

- Live demo: https://o-ankomochi-o.github.io/oshipaw/
- Code: https://github.com/o-ankomochi-o/oshipaw
- Video (under 3 minutes): TODO
- Notebook: attached under Project Files

No live PetFinder.my site or app was scraped or queried. Only the competition datasets were used, and none of their rows or photos appear in the demo or repository.
