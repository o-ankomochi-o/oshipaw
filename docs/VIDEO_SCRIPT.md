# Demo video: plan, narration and click-by-click steps

Limit: 3 minutes. Target length: about 2 min 50 s. The narration below is about 400 words, which
is roughly 2 min 40 s at a calm speaking pace.

Judges first screen entries on the video alone, looking at how clearly it shows a working system.
So the video is mostly the live demo on fresh input, with one short block of validation numbers.
Editing effects earn nothing; a single screen recording with a voice-over is enough.

## Before recording

1. Open https://o-ankomochi-o.github.io/oshipaw/ in a normal (not private) browser window, about
   1280 x 720, zoom 100%.
2. Go to **How it works**, press **Reset demo data** and confirm. This restores the 12 demo pets and
   clears earlier test payments.
3. Have 3 photos of one pet ready in a folder. Use your own photos or photos you have the right to
   use. Do not use photos from the competition data or from PetFinder.my.
4. Have these two images ready to show full screen: `reports/simulation/fundraising_ratio.png` and
   `reports/simulation/abuse_capture.png`. For the validation tables, use the Writeup page or
   `docs/WRITEUP.md`.
5. Do one rehearsal run, then **Reset demo data** again. The amounts on screen depend on what was
   paid before, so record from a clean state.
6. Hide bookmarks, other tabs and notifications. Nothing personal should be on screen.

## Scenes

| # | Time | On screen | Purpose |
|---|---|---|---|
| 1 | 0:00-0:15 | Feed | What it is, in one sentence |
| 2 | 0:15-0:50 | Register a pet, new fan page | Fresh input, both models at work |
| 3 | 0:50-1:20 | Monthly pledge and a treat | Who pays, sponsor match |
| 4 | 1:20-1:40 | Thank-you update, My support | Fans hear back |
| 5 | 1:40-2:05 | Mark as adopted, move the pledge | Graduation and transfer |
| 6 | 2:05-2:35 | Validation tables and two charts | Evidence and limits |
| 7 | 2:35-2:50 | How it works page | Cost, close |

## Narration and steps

### 1. Feed (0:00-0:15)

**Do:** Start on the feed (**Pets**). Scroll slowly past the first two rows, then back up.

> This is OshiPaw. Instead of a donate button, every shelter pet gets a fan page, and you back one
> pet with a few ringgit a month. The pets most likely to wait longest are shown first.

### 2. Register a pet (0:15-0:50)

**Do:**
1. Click **Register a pet**.
2. Fill in the form (prepare the values in advance so typing is quick): name, type, age, breed,
   gender, size, fur, colours, health fields, state.
3. Click **Choose photos** and select the 3 photos.
4. Click **Create fan page**.
5. On the new page, point at the wait label, then at the introduction, then at **How this page was
   made**: the appeal score under each photo, "Model's pick for cover", and the sentence "about N
   in 100 were still waiting after 100 days".

> A rescuer fills in the usual form and adds photos. Nothing is sent to a server: two small models
> run right here in the browser. The first scores the photos and picks the cover. The second, trained
> on past adoption records, estimates how long a pet like this tends to wait and puts it in one of
> three groups. The introduction comes from fixed templates and uses only the facts in the form. It
> is written once, and no language model is called.

### 3. Back a pet (0:50-1:20)

**Do:**
1. Click **Pets**, open **Kopi** (a demo dog marked "Likely a long wait").
2. Click **Become a monthly fan of Kopi**. Leave **RM10** selected. Click **Pay RM10 a month
   (simulated)**.
3. Pause on the thank-you box so the sponsor line is readable, then click **Done**.
4. Click **Send a one-off treat**, choose **A game of fetch**, click **Pay RM5 (simulated)**, then
   **Done**.

> Now I am a visitor. I become a monthly fan for ten ringgit. Payments in this demo are simulated,
> and no card details are asked for. A sponsor adds a match, but only to paid support, never to
> free likes, so bots cannot drain the sponsor's budget. I can also send a one-off treat. It is a
> label on a donation; nothing is bought or shipped.

### 4. News back (1:20-1:40)

**Do:**
1. Still on Kopi's page, scroll to **Updates**. In **What is new?** type one line, for example
   "Kopi played fetch this morning. Thank you!".
2. Tick the box **Send as a treat thank-you to the 1 fan ...**. Click **Post update**.
3. Click **My support** and show **News from your pets**.

> Fans want to hear back. The rescuer posts a short update, with a photo or a clip if they like. One
> thank-you post answers every fan who gave since the last one, so staff never film a clip per
> payment.

### 5. Graduation (1:40-2:05)

**Do:**
1. Go back to Kopi's page, open **How this page was made**, click **Mark as adopted**. The browser
   asks "Mark Kopi as adopted?"; click **OK**.
2. Show the banner "Kopi found a home".
3. Click **My support**. Under **Needs your choice**, pause on the question "Where should your RM10
   a month go next?" and the suggestion, then click **Move my support to Biscuit**.
4. Show the line "Biscuit · RM10 a month · moved from Kopi".

Expected amounts from a clean state (checked on the demo): the pledge shows RM10 + RM10 from the
sponsor; the treat shows RM5 + RM5.

> When a pet is adopted, that is a graduation. My pledge is paused, nothing is charged, and I am
> asked whether to move it to another pet who is still waiting. In our simulation this transfer
> matters more for total funds than the feed order does.

### 6. Evidence (2:05-2:35)

**Do:**
1. Show the wait-time table from the Writeup (about 8 seconds).
2. Show `fundraising_ratio.png` (about 8 seconds).
3. Show `abuse_capture.png` (about 8 seconds).

> The wait-time model is validated with rescuers kept apart between training and test. Sixty-three
> percent of its top tenth are long-stay pets, against twenty-eight percent overall. Our simulation
> says that ranking alone does not create money; recurring pledges and transfer do. Paid-only
> matching stops bots, and monthly caps cut self-dealing from sixty-seven to eighteen percent of a
> sponsor's budget. These are simulations on stated assumptions, not real donations.

### 7. Cost and close (2:35-2:50)

**Do:** Open **How it works** and stay on it.

> Because the models run in the browser and the site is static files, inference costs nothing and
> hosting costs almost nothing. The code and the notebook are linked below. Thank you.

## After recording

- Check the length is under 3:00.
- Upload to YouTube as **Unlisted** or **Public** (Private videos cannot be viewed by judges).
- Put the link in `docs/WRITEUP.md` under Links, and in the Writeup's Media Gallery.
