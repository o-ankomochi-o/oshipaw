# Is a dog or cat in the picture? A check of the `animal` output

Produced by `src/check_animal_head.py`. The output is the ImageNet classifier's probability on its 118 dog and 5 domestic cat classes, from the same backbone that scores photos (`src/add_animal_head.py`). It was not trained on competition data.

| Pictures | Median | Lowest | Highest | At or above 0.1 | At or above 0.15 | At or above 0.2 | At or above 0.3 | At or above 0.5 |
|---|---|---|---|---|---|---|---|---|
| Pawpularity photos (random 1,000) | 0.64 | 0.02 | 0.97 | 99% | 97% | 96% | 90% | 73% |
| Demo cat photos (15) | 0.63 | 0.39 | 0.88 | 100% | 100% | 100% | 100% | 87% |
| Demo cat photos, 50% pushed out of frame (15) | 0.54 | 0.11 | 0.87 | 100% | 93% | 80% | 73% | 53% |
| Demo cat photos, 70% pushed out of frame (15) | 0.09 | 0.02 | 0.83 | 47% | 47% | 47% | 33% | 20% |
| Demo cat photos, 85% pushed out of frame (15) | 0.04 | 0.03 | 0.81 | 33% | 20% | 20% | 20% | 7% |
| Charts from this repository (3) | 0.05 | 0.02 | 0.06 | 0% | 0% | 0% | 0% | 0% |
| Screenshots of the demo with drawn pets (8) | 0.03 | 0.01 | 0.03 | 0% | 0% | 0% | 0% | 0% |
| Drawn test images (8) | 0.04 | 0.01 | 0.07 | 0% | 0% | 0% | 0% | 0% |

Drawn test images one by one: flat grey 0.06, flat white 0.07, noise 0.04, gradient 0.05, checkerboard 0.03, text-like document 0.04, drawn landscape 0.01, empty wall and floor 0.04.

## Is the animal in view, or only at the edge?

When frames are picked from a clip, a frame is kept only if a dog or cat is recognised in the whole frame, in its middle 60% across and in its middle 60% up and down (each at least 0.15). The 15 demo photos were placed on a 4:3 frame and pushed out of it step by step.

| Share of the animal inside the frame | Leaving sideways: kept | Leaving downwards: kept |
|---|---|---|
| 100% | 15 of 15 | 15 of 15 |
| 83% | 14 of 15 | 14 of 15 |
| 67% | 9 of 15 | 11 of 15 |
| 50% | 5 of 15 | 4 of 15 |
| 33% | 0 of 15 | 0 of 15 |
| 17% | 0 of 15 | 0 of 15 |

Of 300 real pet photos, 96% pass this rule. It is used for clip frames only; an uploaded photo is not refused for being off-centre.

## Reading it

- The value is a share of probability, not a calibrated chance that an animal is present.
- The pictures without an animal here are few and artificial. There are no real photos of rooms, people, food or other animals in this check, because the project has none it may use.
- A cut-out cat on a plain background is an easy case; real clips have clutter.
