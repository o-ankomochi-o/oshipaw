# Demo video: plan, narration and steps

Limit: 3 minutes. The current recording is 2:47 long. The narration is 388 words.

Judges first screen entries on the video alone, so it is mostly the live demo on fresh input, with one
block of validation numbers. Each feature shown is one we can back with a measurement or a stated
limit in the Writeup.

## How the current video was made

It is recorded automatically, so it can be remade whenever the demo changes. The scripts are in
`video/` (kept out of the repository together with the video file):

1. `make_assets.py` prepares the pictures for the registration scene: three of the author's own cat
   photos on a drawn background, and one drawn picture with no animal in it.
2. `make_clip.mjs` makes the short clip for scene 5. **It is still photos moved across a drawn room,
   not real footage.** Frame picking has not been tried on real footage.
3. `tts.ps1` reads `narration.json` aloud with the Windows built-in voice and writes one sound file
   per scene.
4. `record.mjs` drives the demo in headless Edge, scene by scene, each scene lasting at least as long
   as its narration, and saves the frames.
5. ffmpeg joins frames and sound into a 1920 x 1080 MP4.

`shots.mjs` takes the ten screenshots in `docs/media/` the same way.

No photo from the competition data or from PetFinder.my is used anywhere in the video or screenshots.

## Scenes

| # | Time | On screen | Purpose |
|---|---|---|---|
| 1 | 0:00-0:16 | Feed | What it is, in one sentence; the care-goal bars |
| 2 | 0:16-0:46 | Register a pet, new fan page | Fresh input, both models at work, the dog-or-cat check |
| 3 | 0:46-1:03 | The rescuer's account, questions | Detail is written by a person, not generated; visitors can ask |
| 4 | 1:03-1:27 | Top up, monthly pledge | Who pays, fees, sponsor match, fan number |
| 5 | 1:27-1:47 | Rescuer's view: best moments of a clip | Fans hear back; frames are picked in the browser |
| 6 | 1:47-2:05 | Graduation | Pledge transfer to a similar pet that is still waiting |
| 7 | 2:05-2:36 | Evidence | Validation and limits |
| 8 | 2:36-2:47 | How it works | Cost, close |

## Narration and steps

### 1. Feed (0:00-0:16)

**Do:** Start on **Pets**. Point at Oyen's card and its care-goal bar, scroll one row down and back.

> This is OshiPaw. Instead of a donate button, every shelter pet gets a fan page, and you back one pet with a few ringgit a month. Pets likely to wait longest come first, and each has a small monthly care goal.

### 2. Register a pet, new fan page (0:16-0:46)

**Do:** Click **Register a pet**. Choose four files: three photos of one cat and one picture with no animal in it. Fill in name, species, age, gender, breed, vaccinated. Click **Create fan page**. Under **How this page was made**, point at "Model's pick for cover", at "No dog or cat recognised in this photo", at the wait label, then at the introduction.

> A rescuer adds photos and fills in the usual form. Nothing is uploaded: two small models run in this browser. One scores the photos and picks the cover. It also sees that one picture has no cat in it, and keeps it off the cover. The other, trained on past adoption records, estimates how long a pet like this tends to wait. The introduction comes from fixed templates. No language model is called.

### 3. The rescuer's account, questions (0:46-1:03)

**Do:** Open **Oyen**. Scroll to **About Oyen, in the rescuer's words**, then to **Questions and comments**. Type a question and click **Post**.

> The story is different. How the pet arrived, its health, what it likes: the rescuer writes that in their own words, and none of it is generated. Visitors can ask questions, and an answered question stays on the page for the next visitor.

### 4. Top up, monthly pledge (1:03-1:27)

**Do:** Click **Become a monthly fan of Oyen**. Point at the card-fee line, click **Add a balance**, pause on the fee comparison, click **Top up RM50 (simulated)**, **Done**, then **Pay RM10 a month from balance (simulated)**. Pause on the sponsor line and the fan number, click **Done**.

> Now I am a fan. Card fees eat small gifts, so I top up a balance once and give from it. Payments here are simulated. I become a monthly fan. A sponsor adds a match, but only to paid support, never to free likes, so bots cannot drain the budget. My first payment gives me a fan number that stays mine.

### 5. Rescuer's view: best moments of a clip (1:27-1:47)

**Do:** Click **Switch to the rescuer's view (demo)**. Open **Post an update (rescuer)**, choose a short clip, click **Pick the best moments from this clip**, press the first photo, type one line, leave the thank-you box ticked, click **Post update**.

> Fans want to hear back. As the rescuer, I attach a short clip. The browser reads twelve frames, drops those where the cat is out of view, and offers the three best. One thank-you post answers every fan who gave.

### 6. Graduation (1:47-2:05)

**Do:** Open **How this page was made**, click **Mark as adopted** (confirm). Show the banner. Click **Back to the fan view**, then **My support**. Under **Needs your choice**, pause on the suggestion and its reasons, then click **Move my support to ...**.

> When a pet is adopted, that is a graduation. My pledge is paused, and I am offered a similar pet who is still waiting. Replayed on real adoption data, eighty-eight percent of these suggestions were true long-stayers, and a hundred fans were spread over eighty-four pets.

### 7. Evidence (2:05-2:36)

**Do:** Show four full-screen slides, about 7 seconds each: the wait-time validation table; `reports/simulation/fundraising_ratio.png` with the learned-order line; the transfer comparison table from `reports/recommend/report.md`; `reports/simulation/abuse_capture.png`.

> The wait-time model is validated with rescuers kept apart. Sixty-three percent of its top tenth are long-stay pets, against twenty-eight percent overall. In simulation, ranking alone does not create money; pledges and transfer do, and the learned order adds a third. Paid-only matching stops bots, and caps cut self-dealing from sixty-seven to eighteen percent. These are simulations on stated assumptions, not real donations.

### 8. How it works (2:36-2:47)

**Do:** Open **How it works** and scroll slowly.

> Everything runs in the browser from static files, so inference costs nothing. Code and notebook are linked below. Thank you.

## Recording it by hand instead

The steps above work by hand on https://o-ankomochi-o.github.io/oshipaw/ in a normal browser window
of about 1280 x 720. Before recording, open **How it works** and press **Reset demo data**. Amounts on
screen depend on earlier payments, so record from a clean state. Use only your own photos.

## After recording

- Check the length is under 3:00.
- Upload to YouTube as **Unlisted** or **Public** (Private videos cannot be viewed by judges).
- Replace the video link in the Writeup's Media Gallery.
