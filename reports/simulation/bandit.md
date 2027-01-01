# Learning feed orders: simulation

Produced by `src/sim_bandit.py` on top of the M4 simulation. Everything about supporters is assumed
(see `fundraising.md`); pets keep their real adoption class and out-of-fold wait prediction. 8 seeds per row.

A learning order keeps the wait groups. Inside a group it ranks by an upper confidence bound on each pet's
support rate, from the views and supports logged so far. `goal` variants move a pet to the back of its group
while new support in the last 30 days covers its assumed care cost (RM60 cat, RM90 dog).

## Default assumptions

| Feed order | Pledge transfer | RM per year | vs newest-first | vs the demo's current feed | Share to never-adopted pets | Never-adopted pets with RM0 | Top 1% of pets take |
|---|---|---|---|---|---|---|---|
| Newest first (typical listing site) | no | 64,336 | 1.00 | 0.78 (sd 0.03) | 57% | 63% | 22% |
| Newest first (typical listing site) | yes | 99,936 | 1.55 | 0.85 (sd 0.02) | 71% | 44% | 17% |
| Predicted wait band, then photo score (the demo's feed before M4) | no | 97,333 | 1.51 | 1.18 (sd 0.08) | 92% | 69% | 69% |
| Predicted wait band, then photo score (the demo's feed before M4) | yes | 133,999 | 2.08 | 1.14 (sd 0.07) | 94% | 54% | 50% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | no | 82,550 | 1.28 | 1.00 (sd 0.00) | 92% | 61% | 43% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | yes | 117,289 | 1.82 | 1.00 (sd 0.00) | 93% | 52% | 32% |
| The demo's feed after M4, and covered pets go to the back of their band | no | 82,569 | 1.28 | 1.00 (sd 0.04) | 92% | 62% | 42% |
| The demo's feed after M4, and covered pets go to the back of their band | yes | 116,496 | 1.81 | 0.99 (sd 0.02) | 93% | 52% | 31% |
| Predicted wait band, then a learned support rate (upper confidence bound) | no | 142,162 | 2.21 | 1.72 (sd 0.15) | 90% | 70% | 74% |
| Predicted wait band, then a learned support rate (upper confidence bound) | yes | 196,405 | 3.05 | 1.68 (sd 0.12) | 91% | 52% | 54% |
| Predicted wait band, then a learned support rate that starts from the photo score | no | 141,337 | 2.20 | 1.71 (sd 0.16) | 89% | 69% | 72% |
| Predicted wait band, then a learned support rate that starts from the photo score | yes | 202,192 | 3.14 | 1.72 (sd 0.11) | 90% | 51% | 53% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | no | 109,146 | 1.70 | 1.32 (sd 0.03) | 88% | 69% | 59% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | yes | 155,023 | 2.41 | 1.32 (sd 0.03) | 89% | 51% | 41% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | no | 168,635 | 2.62 | 2.04 (sd 0.15) | 92% | 69% | 79% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | yes | 238,056 | 3.70 | 2.03 (sd 0.12) | 92% | 50% | 57% |

## photo score tells nothing (photo_corr 0)

| Feed order | Pledge transfer | RM per year | vs newest-first | vs the demo's current feed | Share to never-adopted pets | Never-adopted pets with RM0 | Top 1% of pets take |
|---|---|---|---|---|---|---|---|
| Newest first (typical listing site) | no | 64,336 | 1.00 | 0.87 (sd 0.04) | 57% | 63% | 22% |
| Newest first (typical listing site) | yes | 99,936 | 1.55 | 0.94 (sd 0.02) | 71% | 44% | 17% |
| Predicted wait band, then photo score (the demo's feed before M4) | no | 74,351 | 1.16 | 1.01 (sd 0.03) | 92% | 68% | 63% |
| Predicted wait band, then photo score (the demo's feed before M4) | yes | 105,070 | 1.63 | 0.99 (sd 0.05) | 94% | 56% | 47% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | no | 73,894 | 1.15 | 1.00 (sd 0.00) | 91% | 61% | 39% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | yes | 105,853 | 1.65 | 1.00 (sd 0.00) | 94% | 53% | 30% |
| The demo's feed after M4, and covered pets go to the back of their band | no | 73,860 | 1.15 | 1.00 (sd 0.02) | 91% | 61% | 41% |
| The demo's feed after M4, and covered pets go to the back of their band | yes | 102,577 | 1.60 | 0.97 (sd 0.03) | 94% | 53% | 30% |
| Predicted wait band, then a learned support rate (upper confidence bound) | no | 142,162 | 2.21 | 1.93 (sd 0.18) | 90% | 70% | 74% |
| Predicted wait band, then a learned support rate (upper confidence bound) | yes | 196,405 | 3.05 | 1.86 (sd 0.11) | 91% | 52% | 54% |
| Predicted wait band, then a learned support rate that starts from the photo score | no | 139,495 | 2.17 | 1.89 (sd 0.18) | 91% | 69% | 73% |
| Predicted wait band, then a learned support rate that starts from the photo score | yes | 197,381 | 3.07 | 1.86 (sd 0.12) | 91% | 51% | 54% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | no | 104,849 | 1.63 | 1.42 (sd 0.08) | 88% | 69% | 58% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | yes | 148,686 | 2.31 | 1.40 (sd 0.05) | 90% | 52% | 42% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | no | 168,635 | 2.62 | 2.28 (sd 0.19) | 92% | 69% | 79% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | yes | 238,056 | 3.70 | 2.25 (sd 0.11) | 92% | 50% | 57% |

## pets differ more in appeal (appeal_sigma 1.0)

| Feed order | Pledge transfer | RM per year | vs newest-first | vs the demo's current feed | Share to never-adopted pets | Never-adopted pets with RM0 | Top 1% of pets take |
|---|---|---|---|---|---|---|---|
| Newest first (typical listing site) | no | 64,022 | 1.00 | 0.67 (sd 0.04) | 56% | 68% | 26% |
| Newest first (typical listing site) | yes | 100,354 | 1.57 | 0.75 (sd 0.06) | 72% | 48% | 18% |
| Predicted wait band, then photo score (the demo's feed before M4) | no | 124,656 | 1.95 | 1.30 (sd 0.18) | 93% | 73% | 77% |
| Predicted wait band, then photo score (the demo's feed before M4) | yes | 182,086 | 2.85 | 1.35 (sd 0.18) | 93% | 53% | 55% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | no | 95,796 | 1.50 | 1.00 (sd 0.00) | 92% | 67% | 54% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | yes | 134,340 | 2.10 | 1.00 (sd 0.00) | 93% | 53% | 40% |
| The demo's feed after M4, and covered pets go to the back of their band | no | 88,707 | 1.39 | 0.93 (sd 0.04) | 92% | 67% | 50% |
| The demo's feed after M4, and covered pets go to the back of their band | yes | 125,226 | 1.96 | 0.93 (sd 0.06) | 94% | 54% | 37% |
| Predicted wait band, then a learned support rate (upper confidence bound) | no | 369,573 | 5.77 | 3.83 (sd 0.80) | 93% | 71% | 90% |
| Predicted wait band, then a learned support rate (upper confidence bound) | yes | 516,596 | 8.07 | 3.84 (sd 0.68) | 93% | 51% | 67% |
| Predicted wait band, then a learned support rate that starts from the photo score | no | 372,854 | 5.82 | 3.87 (sd 0.77) | 93% | 71% | 90% |
| Predicted wait band, then a learned support rate that starts from the photo score | yes | 517,920 | 8.09 | 3.85 (sd 0.71) | 92% | 51% | 66% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | no | 162,972 | 2.55 | 1.70 (sd 0.07) | 90% | 72% | 70% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | yes | 227,836 | 3.56 | 1.70 (sd 0.10) | 90% | 51% | 50% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | no | 415,152 | 6.49 | 4.31 (sd 0.81) | 94% | 72% | 90% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | yes | 573,795 | 8.97 | 4.27 (sd 0.68) | 93% | 50% | 66% |

## a quarter of the traffic (views 500)

| Feed order | Pledge transfer | RM per year | vs newest-first | vs the demo's current feed | Share to never-adopted pets | Never-adopted pets with RM0 | Top 1% of pets take |
|---|---|---|---|---|---|---|---|
| Newest first (typical listing site) | no | 16,109 | 1.00 | 0.78 (sd 0.04) | 56% | 88% | 43% |
| Newest first (typical listing site) | yes | 24,643 | 1.53 | 0.87 (sd 0.07) | 72% | 81% | 38% |
| Predicted wait band, then photo score (the demo's feed before M4) | no | 23,316 | 1.45 | 1.13 (sd 0.08) | 92% | 87% | 76% |
| Predicted wait band, then photo score (the demo's feed before M4) | yes | 33,664 | 2.09 | 1.19 (sd 0.07) | 94% | 81% | 62% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | no | 20,623 | 1.28 | 1.00 (sd 0.00) | 92% | 82% | 55% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | yes | 28,341 | 1.76 | 1.00 (sd 0.00) | 94% | 78% | 47% |
| The demo's feed after M4, and covered pets go to the back of their band | no | 20,931 | 1.30 | 1.02 (sd 0.03) | 92% | 82% | 56% |
| The demo's feed after M4, and covered pets go to the back of their band | yes | 28,005 | 1.74 | 0.99 (sd 0.07) | 94% | 78% | 47% |
| Predicted wait band, then a learned support rate (upper confidence bound) | no | 29,340 | 1.82 | 1.42 (sd 0.16) | 89% | 89% | 81% |
| Predicted wait band, then a learned support rate (upper confidence bound) | yes | 41,453 | 2.59 | 1.46 (sd 0.12) | 94% | 81% | 64% |
| Predicted wait band, then a learned support rate that starts from the photo score | no | 32,894 | 2.05 | 1.60 (sd 0.17) | 90% | 88% | 80% |
| Predicted wait band, then a learned support rate that starts from the photo score | yes | 43,338 | 2.69 | 1.53 (sd 0.13) | 93% | 80% | 62% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | no | 29,014 | 1.80 | 1.41 (sd 0.11) | 90% | 88% | 76% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | yes | 38,737 | 2.41 | 1.37 (sd 0.10) | 92% | 80% | 60% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | no | 41,761 | 2.60 | 2.03 (sd 0.20) | 92% | 87% | 83% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | yes | 58,462 | 3.64 | 2.06 (sd 0.08) | 94% | 76% | 64% |

## four times the traffic (views 8000)

| Feed order | Pledge transfer | RM per year | vs newest-first | vs the demo's current feed | Share to never-adopted pets | Never-adopted pets with RM0 | Top 1% of pets take |
|---|---|---|---|---|---|---|---|
| Newest first (typical listing site) | no | 257,527 | 1.00 | 0.78 (sd 0.01) | 56% | 24% | 13% |
| Newest first (typical listing site) | yes | 405,898 | 1.58 | 0.85 (sd 0.02) | 68% | 15% | 11% |
| Predicted wait band, then photo score (the demo's feed before M4) | no | 382,805 | 1.49 | 1.15 (sd 0.06) | 92% | 39% | 66% |
| Predicted wait band, then photo score (the demo's feed before M4) | yes | 550,811 | 2.14 | 1.16 (sd 0.06) | 91% | 32% | 48% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | no | 332,139 | 1.29 | 1.00 (sd 0.00) | 92% | 35% | 39% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | yes | 475,670 | 1.85 | 1.00 (sd 0.00) | 91% | 32% | 29% |
| The demo's feed after M4, and covered pets go to the back of their band | no | 318,076 | 1.24 | 0.96 (sd 0.02) | 91% | 35% | 33% |
| The demo's feed after M4, and covered pets go to the back of their band | yes | 455,181 | 1.77 | 0.96 (sd 0.02) | 90% | 31% | 25% |
| Predicted wait band, then a learned support rate (upper confidence bound) | no | 605,585 | 2.35 | 1.82 (sd 0.20) | 90% | 39% | 72% |
| Predicted wait band, then a learned support rate (upper confidence bound) | yes | 852,262 | 3.31 | 1.79 (sd 0.11) | 90% | 33% | 53% |
| Predicted wait band, then a learned support rate that starts from the photo score | no | 600,226 | 2.33 | 1.81 (sd 0.19) | 89% | 39% | 71% |
| Predicted wait band, then a learned support rate that starts from the photo score | yes | 850,952 | 3.30 | 1.79 (sd 0.11) | 89% | 32% | 52% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | no | 402,992 | 1.56 | 1.21 (sd 0.04) | 87% | 39% | 42% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | yes | 570,970 | 2.22 | 1.20 (sd 0.03) | 87% | 32% | 31% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | no | 673,973 | 2.62 | 2.03 (sd 0.19) | 92% | 40% | 78% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | yes | 957,015 | 3.72 | 2.01 (sd 0.12) | 91% | 31% | 56% |

## more optimism (ucb_z 2)

| Feed order | Pledge transfer | RM per year | vs newest-first | vs the demo's current feed | Share to never-adopted pets | Never-adopted pets with RM0 | Top 1% of pets take |
|---|---|---|---|---|---|---|---|
| Newest first (typical listing site) | no | 64,336 | 1.00 | 0.78 (sd 0.03) | 57% | 63% | 22% |
| Newest first (typical listing site) | yes | 99,936 | 1.55 | 0.85 (sd 0.02) | 71% | 44% | 17% |
| Predicted wait band, then photo score (the demo's feed before M4) | no | 97,333 | 1.51 | 1.18 (sd 0.08) | 92% | 69% | 69% |
| Predicted wait band, then photo score (the demo's feed before M4) | yes | 133,999 | 2.08 | 1.14 (sd 0.07) | 94% | 54% | 50% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | no | 82,550 | 1.28 | 1.00 (sd 0.00) | 92% | 61% | 43% |
| Predicted wait band, then photo score + daily shuffle noise (the demo's feed after M4) | yes | 117,289 | 1.82 | 1.00 (sd 0.00) | 93% | 52% | 32% |
| The demo's feed after M4, and covered pets go to the back of their band | no | 82,569 | 1.28 | 1.00 (sd 0.04) | 92% | 62% | 42% |
| The demo's feed after M4, and covered pets go to the back of their band | yes | 116,496 | 1.81 | 0.99 (sd 0.02) | 93% | 52% | 31% |
| Predicted wait band, then a learned support rate (upper confidence bound) | no | 132,658 | 2.06 | 1.61 (sd 0.18) | 87% | 68% | 68% |
| Predicted wait band, then a learned support rate (upper confidence bound) | yes | 186,463 | 2.90 | 1.59 (sd 0.14) | 89% | 51% | 50% |
| Predicted wait band, then a learned support rate that starts from the photo score | no | 132,888 | 2.07 | 1.61 (sd 0.18) | 87% | 67% | 66% |
| Predicted wait band, then a learned support rate that starts from the photo score | yes | 184,298 | 2.87 | 1.57 (sd 0.17) | 89% | 51% | 48% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | no | 105,304 | 1.64 | 1.28 (sd 0.03) | 85% | 68% | 52% |
| Same, and pets whose 30-day care goal is covered go to the back of their band | yes | 148,638 | 2.31 | 1.27 (sd 0.06) | 88% | 51% | 38% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | no | 168,635 | 2.62 | 2.04 (sd 0.15) | 92% | 69% | 79% |
| Predicted wait band, then true appeal (upper bound for learning, not achievable) | yes | 238,056 | 3.70 | 2.03 (sd 0.12) | 92% | 50% | 57% |

## Limits

- The simulated world is stationary: a pet's appeal never changes, which flatters any learner.
- Views follow rank only (position bias 1/rank), so a pet at the bottom of a long group is barely seen.
- The photo-score start uses an assumed strength (0.15 per sd); a live site would have to fit it.
- Care goals use two assumed figures and count new support only, not pledge renewals.
