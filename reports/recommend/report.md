# Hand-over suggestions: offline comparison

Produced by `src/recommend_eval.py`. Pets and outcomes are the real adoption table; the wait-time prediction is out-of-fold.

Each trial: a pool of 300 listed pets, and 100 fans whose pet was just adopted, handled one after another. 200 trials.
In the pool, 74.5% of pets are real long-stayers (not adopted within 100 days). The pool is drawn in proportion to an assumed number of days listed, so long-stayers pile up in it, as they would on a live site.

| Rule | Suggested pet is a real long-stayer | Similarity to the fan's pet | Same species | Different pets given a fan | Fans sent to the top 5 pets |
|---|---|---|---|---|---|
| Random pet | 74.9% | 0.52 | 50% | 85 of 100 | 12% |
| Longest predicted wait only | 97.5% | 0.51 | 52% | 1 of 100 | 100% |
| Most similar only | 69.1% | 0.92 | 100% | 76 of 100 | 15% |
| Wait group + species and age (demo before) | 88.7% | 0.73 | 100% | 73 of 100 | 17% |
| Wait group + similarity, no spreading | 87.3% | 0.89 | 100% | 49 of 100 | 28% |
| Wait group + similarity + spreading (demo now) | 88.4% | 0.86 | 100% | 84 of 100 | 12% |

## Reading it

- **Long-stayer share** uses the real outcome. A random pick already reaches the pool's share, so the room for improvement is the gap between that share and 100%.
- **Similarity** is the demo's own definition (species, age, breed, size, fur, colours, gender, single or group). The rule that maximises it scores highest by construction. It is not a measured preference: the data has no fan choices.
- **Spread** is the last two columns. A rule that sends every fan to the same few pets leaves the others with nobody.

## Other pool sizes (60 trials each)

**pool 100, fans 100** (pool long-stayer share 75.6%)

| Rule | Suggested pet is a real long-stayer | Similarity to the fan's pet | Same species | Different pets given a fan | Fans sent to the top 5 pets |
|---|---|---|---|---|---|
| Random pet | 77.3% | 0.52 | 50% | 63 of 100 | 17% |
| Longest predicted wait only | 96.7% | 0.52 | 50% | 1 of 100 | 100% |
| Most similar only | 71.3% | 0.90 | 100% | 52 of 100 | 24% |
| Wait group + species and age (demo before) | 88.2% | 0.72 | 100% | 36 of 100 | 34% |
| Wait group + similarity, no spreading | 87.9% | 0.85 | 100% | 27 of 100 | 46% |
| Wait group + similarity + spreading (demo now) | 88.6% | 0.83 | 99% | 36 of 100 | 28% |

**pool 1000, fans 100** (pool long-stayer share 73.5%)

| Rule | Suggested pet is a real long-stayer | Similarity to the fan's pet | Same species | Different pets given a fan | Fans sent to the top 5 pets |
|---|---|---|---|---|---|
| Random pet | 74.1% | 0.52 | 51% | 95 of 100 | 9% |
| Longest predicted wait only | 96.7% | 0.50 | 51% | 1 of 100 | 100% |
| Most similar only | 66.1% | 0.95 | 100% | 90 of 100 | 11% |
| Wait group + species and age (demo before) | 88.8% | 0.72 | 100% | 94 of 100 | 10% |
| Wait group + similarity, no spreading | 86.5% | 0.91 | 100% | 71 of 100 | 18% |
| Wait group + similarity + spreading (demo now) | 87.3% | 0.90 | 100% | 100 of 100 | 5% |

**pool 300, fans 300** (pool long-stayer share 74.6%)

| Rule | Suggested pet is a real long-stayer | Similarity to the fan's pet | Same species | Different pets given a fan | Fans sent to the top 5 pets |
|---|---|---|---|---|---|
| Random pet | 75.0% | 0.52 | 51% | 190 of 300 | 7% |
| Longest predicted wait only | 96.7% | 0.51 | 52% | 1 of 300 | 100% |
| Most similar only | 70.5% | 0.92 | 100% | 154 of 300 | 11% |
| Wait group + species and age (demo before) | 87.8% | 0.72 | 100% | 106 of 300 | 15% |
| Wait group + similarity, no spreading | 87.2% | 0.89 | 100% | 77 of 300 | 25% |
| Wait group + similarity + spreading (demo now) | 88.1% | 0.86 | 100% | 106 of 300 | 11% |

## Limits

- No data on whether a fan accepts a suggestion, or whether likeness makes acceptance more likely. That is the first thing to measure in a pilot.
- The pool composition rests on assumed days listed per class (1, 4, 19, 60, 200).
- One fan per adopted pet, and every fan follows the suggestion.
- Similarity uses form fields only. Photos are not compared.
