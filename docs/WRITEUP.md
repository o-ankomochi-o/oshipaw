# OshiPaw: fan pages for the pets who wait longest

*Back one shelter pet like a fan, from RM3. The pets least likely to be adopted are shown first, and both models run in the visitor's browser.*

<!-- Draft for the Kaggle Writeup. Limit: 1,500 words. -->

## The problem

A "Donate now" button asks people to fund an organisation. People who cannot adopt would rather follow one animal: see it, root for it, and hear back. In Japanese fan culture that is *oshi*, the one you back. OshiPaw gives every listed pet a fan page and turns that attachment into small recurring payments, steering attention to the pets that will wait longest and cost most to keep.

## What it does

1. **Register.** A rescuer fills in the usual form and adds photos, or a short clip from which the browser offers its three best frames.
2. **Fan page, generated once.** The photo model picks the cover, skipping pictures with no dog or cat. The wait-time model places the pet in one of three groups (shorter, longer, longest expected wait). An introduction is built from templates using only the form's facts, and is labelled as generated.
3. **The rescuer's own account.** How the animal arrived, its health, character and likes are written by the rescuer and shown as written; none of it is generated. Visitors can ask questions, and answers stay on the page.
4. **Feed.** Longest-wait group first. Inside a group the order is learned from views and completed payments, and a pet whose 30 days of care are covered moves back.
5. **Back a pet.** A monthly pledge (RM5/10/20) or a one-off named treat (RM3 to RM10). The treat is a label on a donation: nothing is bought or shipped. A fan can top up a balance and give from it, so the card fee is paid once.
6. **Sponsor matching.** Sponsors add money to *paid* support only, never to free likes.
7. **News back.** One thank-you post answers every fan who gave since the last one. A monthly live session on the rescuer's own channel covers several pets; the site carries its announcement, voted questions and recap.
8. **Graduation.** When a pet is adopted, its fans are offered a transfer of their pledge to a similar pet that is still waiting.
9. **Small goals and recognition.** Each page shows how much of 30 days of care recent support covered, and a first payment earns a permanent fan number. These follow published findings on goal proximity and fan recognition (sources in the repository); their effect here is unmeasured and care costs are assumed.

## Who pays, and how money reaches rescuers

- **Fans** pay pledges and treats. **Sponsors** commit a monthly budget released as matches.
- **Intended path:** fan to payment provider to PetFinder.my, which pays out to the verified rescuer who listed the pet and can check that payer and payee differ.
- **Simulated in the demo:** all payments and balances (no card details are asked for), sponsor budgets, renewals and payouts. Demo pets, stories, fans and sponsors are synthetic and documented in the repository.

## The models, and how they were validated

Everything below is in the attached Notebook, which runs on CPU.

**Wait-time model.** LightGBM on form fields only, trained on 14,993 Adoption Prediction profiles. It is judged as a ranking. Validation is 5-fold, grouped by rescuer.

| Model | AUC, "not adopted after 100 days" | Long-stay pets in the top 10% |
|---|---|---|
| Random order | 0.511 | 30.5% |
| Age only | 0.643 | 38.2% |
| Logistic regression | 0.720 | 60.7% |
| LightGBM (deployed) | 0.736 ± 0.010 | 63.4% |
| LightGBM, split ignoring rescuers | 0.763 | 69.1% |

- The last row is what a careless split would have reported.
- Adding description text changed AUC by 0.002 or less, so the deployed model needs no text and no language model.
- Share not adopted after 100 days by group: 14%, 32% and 56% (28% overall).

**Photo-appeal model.** Frozen ImageNet MobileNetV3-Large embeddings plus a ridge layer, trained on 9,912 Pawpularity photos.

| Model | Rank correlation | Pairs ordered correctly |
|---|---|---|
| Chance | 0.00 | 50.0% |
| Frozen embeddings + ridge (deployed) | 0.34 | 62.0% |
| Fine-tuned network (GPU run) | 0.31 | 60.8% |

The simpler model beat the fine-tuned one, so we ship it. The network's original 123 dog and cat classes give a "dog or cat in the picture" check with no new training: 97% of 1,000 real pet photos passed, and none of 19 charts, screenshots and drawn images. It is untested on real photos without pets.

**What the models get wrong.** About a quarter of long-stay pets fall in the bottom half of the ranking. Single-listing rescuers are under-estimated by about 0.11. The data is from 2018. In clip frames, a half-visible animal still passes about a third of the time, so the rescuer makes the final choice.

**Browser parity.** Both models are exported to ONNX (5.8 MB and 14.4 MB) and reproduce the Python predictions on 212 synthetic profiles.

## Does "longest wait first" raise more money?

We could not measure this, so we simulated it. Pets keep their real adoption class and out-of-fold prediction; supporter behaviour is assumed. Figures are fan money over a year, relative to a newest-first feed.

| Setting | Ratio |
|---|---|
| One-off support only | 0.95 to 1.00 |
| Wait group, photo score, daily shuffle (our first feed) | 1.28 |
| Pledge transfer at adoption, newest-first feed | 1.55 |
| First feed with pledge transfer | 1.82 |
| Learned order with care goals and transfer (deployed) | 2.4 |

Reordering alone moves money between pets without creating any. The gain comes from pledges, which last longer on pets that stay listed, and **pledge transfer is a bigger lever than ranking**. Ranking changes who is funded: the share going to pets not adopted within 100 days rises from 57% to about 90%. Learning the order adds about a third but concentrates money: the top 1% of pets take about 41% instead of 32% (over 50% without the care-goal rule).

**Who gets a transferred pledge.** Replayed on the real adoption table (100 fans, 300 listed pets), the demo's rule suggests a real long-stayer 88% of the time (random pick 75%), a pet more like the fan's own (similarity 0.86 against 0.52), and spreads the fans over 80-plus pets. Suggesting only the longest predicted wait scores above 90% but sends every fan to one pet. Similarity is defined, not learned. Transfer acceptance (assumed 60%) is the first thing to measure.

## Bots and abuse

- If sponsors paid per free like, 100 bot accounts would take 91% of the budget; matching paid support only, 0%.
- A rescuer paying their own pets from ten accounts took 67% of the budget. Monthly caps per pet and per fan cut this to 18% and cost honest fans about 4% of their matches.
- Caps bound the loss; they do not remove it. A real deployment needs verified rescuers.

## Cost per 1,000 active users

| Per month, 1,000 active users | Estimate | Basis |
|---|---|---|
| Model inference | US$0 | Runs in the browser; no server, no paid API |
| Static hosting | US$0 to 4 | Measured first load 18.2 MB compressed, then cached; about 18 GB a month |
| Database, webhooks, media storage | US$5 to 25 | Not built; our estimate |
| **Funds from fans** | **about RM345** (RM140 to RM690) | First-feed simulation scaled to 6 profile views per user; 0.5% of views convert (0.2% to 1%) |
| Payment fees, one charge per payment | about RM60 (17%) | Stripe Malaysia list price: 3% + RM1.00 per charge, 0.7% more on subscriptions |
| Payment fees, RM20 prepaid top-ups | about RM28 (8%) | Same price list |

Text comes from templates and clip frames are picked on the rescuer's device, so nothing costs per view. **The largest cost is the payment fee, not computing.** At list price a RM3 treat loses 36% and a RM10 pledge 14%, which is why the demo has a prepaid balance and shows each fan the fees saved; holding balances would need a licence. The conversion rate is unmeasured; in the low case the fixed backend would take much of RM140, so the system makes most sense on PetFinder.my's existing accounts and storage.

## Limitations

- Fundraising, transfer and abuse results are simulations on assumed behaviour, not evidence from real donations.
- Traffic is held fixed across feed orders.
- The demo has no accounts, shared database or real payments; everything lives in one browser.
- Clip frame picking was tested on clips made from still photos, not real footage.
- Group placement relies on self-reported fields, which a dishonest rescuer could tune.

No live PetFinder.my site or app was scraped or queried. Only the competition datasets were used, and none of their rows or photos appear in the demo or repository; the demo's cat photos are the author's own.
