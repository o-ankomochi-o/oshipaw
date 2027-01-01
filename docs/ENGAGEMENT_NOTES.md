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
| The rescuer's account | Registration form, fan page | Four free-text parts (how the animal came to them, health history, character, likes), shown as written, never generated; an empty part is shown as not written, with a button to ask |
| Questions and comments | Fan page | Up to 300 characters, three posts a day per page; the rescuer answers and can remove; answered questions stay on the page; paying fans are shown with their fan number |
| Joint live sessions | Feed, fan page, `#/live` | An announcement with date and pets, questions sent beforehand with one vote a person, and a recap with the support given in the two hours from the start. The site does not stream and takes no money in the stream |
| Best moments of a clip | Update form, registration | Twelve frames at even steps, scored in the browser by the photo model; the top three that are not empty, with blurred frames marked down and picks kept apart in time. One optional line about how much moved, from frame-to-frame change. No upload, no outside service |
| Fan number and "fan since" | Fan page, thank-you screen, My support | Order of first completed payment for that pet; kept after adoption; cheers and declined payments earn none |

The code is in `web/js/goals.js`, `web/js/fans.js` and `web/js/talk.js`, each with a test file of the same name in `web/dev/`.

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

**Telling the whole story, and answering questions.** A survey on why people do not take part in crowdfunding names lack of trust as a deterrent, and a survey of about 5,000 Japanese backers (run by a crowdfunding company) found the main complaint was poor communication. A US study of medical campaigns found that of updates, photos, videos and comments, only hearts and comments were linked to the number of donations, weakly. None of this is a test of our design. The rule we hold to is narrower: the rescuer's account is written by the rescuer, and the automatic introduction never adds to it.

**One session for many fans.** Answering each fan alone does not scale for a rescuer who is busy with animals, so contact is one-to-many throughout: one thank-you update, answered questions that stay on the page, and about once a month a joint live session on a channel the rescuer already uses. Questions are collected beforehand and ordered by votes, so one answer serves everyone who asked. Money stays on the pets' pages for the reason in the next paragraph.

**What we chose not to build.** Ranked lists of givers and larger displays for larger gifts. In a randomised field experiment on a Chinese live-streaming platform (Yao, Lu and Chen 2024, abstract only read), showing more tips from other viewers made real viewers tip less and leave sooner, mostly the heavy tippers. Interviews with 23 YouTube Super Chat buyers describe small gifts being overshadowed by large ones. A large analysis of YouTube streams found more than 80% of chatting viewers never pay. This product collects many small gifts, so fan numbers follow order of joining, not amount, and free cheers and comments stay open to everyone.

**Care cost as the unit.** Shelter sponsorship programmes commonly tie the monthly amount to an
estimated cost per animal.

## Assumptions and limits

- **The clip picker has only been tried on a made-up clip** (demo cat photos moved around a canvas, with a still part, a swaying part, an empty part, a shaking part and a blurred part). It read 12 frames in under two seconds, never picked the empty or blurred frames, and called the clip lively. Its first top pick was a frame with the cat half out of the picture. An "animal in view" check was added for that (`reports/photo_appeal/animal_check.md`): it removes every frame with two thirds of the animal outside and about two thirds of those with half outside, so some half-visible frames still get through, and the rescuer makes the final choice. A scene cut also counts as movement. It has not been tried on real footage.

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
- Crowdfunding: Motivations and Deterrents for Participation. https://www.researchgate.net/publication/275961145_Crowdfunding_Motivations_and_Deterrents_for_Participation
- Yao, Lu, Chen (2024), field experiment on viewer tipping and peer effects; registry entry https://www.socialscienceregistry.org/trials/19951
- Lin (2024). 'Let's purchase coloured live chat messages'. https://www.tandfonline.com/doi/full/10.1080/1369118X.2024.2442407
- Zhao et al. (2025). Who Reaps All the Superchats? https://arxiv.org/html/2503.00825v1
- jeki, survey on fan-funded celebration advertising (2025 release). https://www.jeki.co.jp/info/files/upload/20250227/%E6%8E%A8%E3%81%97%E6%B4%BB%E3%83%BB%E5%BF%9C%E6%8F%B4%E5%BA%83%E5%91%8A%E8%AA%BF%E6%9F%BB2024_%E3%83%AA%E3%83%AA%E3%83%BC%E3%82%B9_250227HP.pdf
- Shelter sponsorship pages, for example https://valleyanimal.org/sponsor/ and https://www.griffinpondanimalshelter.com/sponsor-a-shelter-pets-stay
