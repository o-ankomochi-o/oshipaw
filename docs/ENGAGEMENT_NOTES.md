# Notes behind the care goal and the waiting-day milestones

Added on 2027-01-01, after the first Writeup submission. These features are design choices based on
published findings about giving and about fan culture. **Their effect in this product has not been
measured or simulated.** The fundraising simulation in `reports/simulation` does not include them.

## What was added

| Feature | Where | Rule |
|---|---|---|
| Care goal | Feed cards, fan page, checkout | Paid support and sponsor matches in the last 30 days, against an assumed cost of 30 days of care |
| "Not covered yet" pointer | Fan page of a covered pet | Uncovered pets, longest expected wait group first (the wait-time model's groups), then the smaller share covered |
| Waiting-day milestones | Feed cards, fan page | Day 30, 100, 200 and 365 since the page opened, shown from 7 days before to 2 days after |
| Days of care | Checkout, My support | Amount divided by the pet's assumed daily care cost |
| Fan number and "fan since" | Fan page, thank-you screen, My support | Order of first completed payment for that pet; kept after adoption; cheers and declined payments earn none |

The code is in `web/js/goals.js` and `web/js/fans.js`, with tests in `web/dev/goals.test.mjs` and `web/dev/fans.test.mjs`.

## Why

**A small goal that looks reachable.** Field studies report that contributions rise as a cause nears
its goal (Cryder, Loewenstein and Seltman, "Goal gradient in helping behavior"). A later
dissertation chapter argues that most of this comes from people being put off when a campaign looks
far from its target, rather than from extra motivation near the end. Both readings point the same
way for design: keep the goal small. So the goal here is one pet's care for 30 days, not a campaign
total, and it uses a rolling 30 days so no bar drops to zero on the first of the month.

**Passing support on.** A 2025 paper on the "closing-the-gap" effect reports that donors give more
to the cause farther from its goal when they see it next to one that is closer. A covered pet's page
therefore names one uncovered pet, chosen from the longest expected wait group first.

**Dates that fans mark together.** Surveys of Japanese fan culture ("oshi-katsu") describe fans
pooling money to mark an idol's birthday, mainly to do something together and to be seen. These are
surveys run by a company that sells such campaigns, so the figures are not independent. A shelter
pet has no public birthday, but it has waiting days. The milestone is shown ahead of time so fans
can act on the day. It is a prompt, not a deadline: nothing is lost if the day passes.

**Seeing what the money did.** Sources on monthly giving name clear impact as a main reason donors
stay, and a study of DonorsChoose found that telling donors the outcome mattered for retention.
Most of the monthly-giving figures come from vendors, not peer-reviewed work. Showing an amount as
days of care is a cheap way to make impact concrete.

**Being recognised.** A survey of 343 people who back creators by subscription found that recognition, image and altruism play a larger part there than in one-off campaigns. Surveys rely on what people say about their own motives. A fan number is a cheap form of recognition that costs the rescuer no work, and tying it to completed payments keeps it from being farmed.

**Updates in moderation.** A 2025 study of 1,261 medical campaigns on a Chinese platform found that progress updates raised success with diminishing returns at high frequency, and that most effects of the written story disappeared once photos and progress were counted. A US study of GoFundMe found only weak links. The existing design, one thank-you update for everyone who gave since the last, fits the first result; nothing was changed for it.

**Care cost as the unit.** Shelter sponsorship programmes commonly tie the monthly amount to an
estimated cost per animal.

## Assumptions and limits

- **The care costs are made up for the demo**: RM60 a month for a cat, RM70 to RM130 for a dog by
  size, 60% more for each extra animal in a group (up to five), RM30 more with an injury. A real
  deployment would let each rescuer enter a figure, and that figure would need checking, because a
  dishonest rescuer could inflate it.
- A large goal can look far away. A large injured dog has a goal of RM140, which is 14 to 47 gifts
  at the demo's treat sizes before the sponsor match.
- The waiting-day count starts when the page is opened in this demo, not when the animal entered
  the shelter. The three demo pets with long counts have made-up dates.
- No test here shows that these features raise more money, or that the pointer moves support to
  long-stay pets.

## Sources

- Cryder, Loewenstein, Seltman. Goal gradient in helping behavior. https://www.cmu.edu/dietrich/sds/docs/loewenstein/GoalGradient.pdf
- Exit, Voice, and Charity: Essays on the Economics of Charitable Giving (UC Berkeley dissertation). https://escholarship.org/uc/item/77t0t495
- Habib, Hardisty, White, Kim (2025). The Closing-the-Gap Effect. https://journals.sagepub.com/doi/10.1177/00222437241270225
- Social information decreases giving in late-stage fundraising campaigns. https://pmc.ncbi.nlm.nih.gov/articles/PMC9714697/
- Donor Retention in Online Crowdfunding Communities: A Case Study of DonorsChoose.org. https://arxiv.org/pdf/1503.02729
- Crowdfunding motivations: A focus on donors' perspectives. https://www.sciencedirect.com/science/article/abs/pii/S0040162518309223
- Holistic Influence of Multimodal Medical Crowdfunding Affordances on Charitable Crowdfunding Outcome (2025). https://pmc.ncbi.nlm.nih.gov/articles/PMC12494109/
- A cross-sectional study of social inequities in medical crowdfunding campaigns in the United States. https://arxiv.org/pdf/1908.11018
- jeki, survey on fan-funded celebration advertising (2025 release). https://www.jeki.co.jp/info/files/upload/20250227/%E6%8E%A8%E3%81%97%E6%B4%BB%E3%83%BB%E5%BF%9C%E6%8F%B4%E5%BA%83%E5%91%8A%E8%AA%BF%E6%9F%BB2024_%E3%83%AA%E3%83%AA%E3%83%BC%E3%82%B9_250227HP.pdf
- Shelter sponsorship pages, for example https://valleyanimal.org/sponsor/ and https://www.griffinpondanimalshelter.com/sponsor-a-shelter-pets-stay
