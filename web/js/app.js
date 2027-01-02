import { ageText, generateBio } from "./bio.js";
import { analyseClip } from "./clip.js";
import { coverUrl } from "./avatar.js";
import { h, petName as displayName, rm } from "./dom.js";
import { goalMeter, openCheckout, supportPageNodes, supportPanel } from "./fan-ui.js";
import { goalProgress, milestone, waitingDays } from "./goals.js";
import { dayKey, petTotals, recommendNext } from "./matching.js";
import { ANIMAL_MIN, photoTensorData, predictWait, scorePhotoFull, warmUp } from "./models.js";
import { addView, allPets, deleteFrom, deletePet, ensureSeeded, feedOrderLearned, getPet, loadLabels, putPet, resetAll, viewStats } from "./store.js";
import { liveListNodes, liveNotice, livePageNodes } from "./live-ui.js";
import { aboutSection, allTalk, talkSection } from "./talk-ui.js";
import { ABOUT_SECTIONS, cleanAbout } from "./talk.js";
import { graduate, ledger as loadLedger, now as demoNow, subs as loadSubs } from "./support.js";
import { allUpdates, markSeen, myUnseen, updatesSection } from "./updates-ui.js";

const app = document.getElementById("app");
const MAX_PHOTOS = 8;
const LIMITS = { ageMonths: 255, quantity: 20, fee: 3000, note: 300, name: 40 };

const BAND = {
  longest: { label: "Likely a long wait", cls: "badge-longest" },
  longer: { label: "May wait a while", cls: "badge-longer" },
  shorter: { label: "Likely adopted sooner", cls: "badge-shorter" },
};
const YES_NO = { 1: "Yes", 2: "No", 3: "Not sure" };

let labels = null;

const breedName = (f) => (labels.breeds[String(f.Type)] || []).find((b) => b.id === f.Breed1)?.name || "Breed not listed";
const stateName = (f) => labels.states.find((s) => s.id === f.State)?.name;
const speciesName = (f) => (f.Type === 1 ? "Dog" : "Cat");
const band = (pet) => pet.status === "graduated"
  ? h("span", { class: "badge badge-adopted" }, "Found a home")
  : h("span", { class: `badge ${BAND[pet.wait.band].cls}` }, BAND[pet.wait.band].label);

function setPage(title, navKey, ...nodes) {
  document.title = `${title} | OshiPaw`;
  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === navKey) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  app.replaceChildren(...nodes.flat().filter((n) => n != null && n !== false));
  window.scrollTo(0, 0);
}

// ---------- feed ----------
let feedFilter = 0;

async function viewFeed() {
  const [everyone, entries, unseen] = await Promise.all([allPets(), loadLedger(), myUnseen()]);
  const fresh = new Set(unseen.map((u) => u.petId));
  const at = await demoNow();
  // Wait group first; inside a group, the learned support rate, with covered pets at the back (web/js/feed.js).
  const waiting = everyone.filter((p) => p.status !== "graduated");
  const covered = new Set(waiting.filter((p) => goalProgress(p, entries, at).covered).map((p) => p.id));
  const pets = feedOrderLearned(everyone, await viewStats(waiting, entries), covered);
  const graduates = everyone.filter((p) => p.status === "graduated").sort((a, b) => b.graduatedAt - a.graduatedAt);
  const card = (pet) => petCard(pet, petTotals(pet.id, entries), fresh.has(pet.id), pet.status === "graduated" ? null : goalProgress(pet, entries, at), milestone(pet, at));
  const grid = h("div", { class: "grid" });
  const count = h("p", { class: "muted", "aria-live": "polite" });

  function draw() {
    const shown = pets.filter((p) => feedFilter === 0 || p.fields.Type === feedFilter);
    count.textContent = `${shown.length} ${shown.length === 1 ? "pet" : "pets"}, longest expected wait first`;
    grid.replaceChildren(...(shown.length ? shown.map(card) : [h("p", { class: "empty" }, "No pets here yet. ", h("a", { href: "#/register" }, "Register the first one."))]));
  }
  const chip = (label, value) => h("button", {
    class: "chip", type: "button", "aria-pressed": String(feedFilter === value),
    onclick: (e) => {
      feedFilter = value;
      e.currentTarget.parentElement.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
      e.currentTarget.setAttribute("aria-pressed", "true");
      draw();
    },
  }, label);

  draw();
  setPage("Pets waiting for fans", "feed",
    h("section", { class: "hero" },
      h("h1", {}, "Be a fan of a pet who is still waiting."),
      h("p", {}, "Some shelter pets wait months for a home. They are shown first here, so the ones who need fans most are the ones you meet first.")),
    await liveNotice(),
    h("div", { class: "toolbar" },
      h("div", { class: "chips", role: "group", "aria-label": "Filter by species" }, chip("All", 0), chip("Dogs", 1), chip("Cats", 2)),
      count),
    grid,
    graduates.length
      ? h("section", { class: "graduates" }, h("h2", {}, "Found a home"),
          h("p", { class: "muted" }, "Adopted pets leave the queue. Their fans choose who to support next."),
          h("div", { class: "grid" }, graduates.map(card)))
      : null);
}

function petCard(pet, totals, hasNews = false, goal = null, mark = null) {
  const f = pet.fields;
  return h("a", { class: "card", href: `#/pet/${encodeURIComponent(pet.id)}` },
    h("div", { class: "card-photo" },
      h("img", { src: coverUrl(pet), alt: pet.photos.length ? `Photo of ${displayName(f)}` : `Illustration of ${displayName(f)}`, loading: "lazy" }),
      band(pet),
      pet.source === "demo" ? h("span", { class: "tag" }, "Demo") : null,
      hasNews ? h("span", { class: "tag tag-news" }, "New update") : null,
      mark ? h("span", { class: "tag tag-day" }, markText(mark)) : null),
    h("div", { class: "card-body" },
      h("h3", {}, displayName(f)),
      h("p", { class: "muted" }, [speciesName(f), ageText(f.Age), breedName(f)].join(" · ")),
      h("p", { class: "excerpt" }, pet.bio.text.split(". ").slice(1, 3).join(". ") + "."),
      goal ? goalMeter(goal) : null,
      h("p", { class: "card-support" },
        goal ? (goal.covered ? "30 days of care covered" : `${rm(goal.left)} to go for 30 days of care`) : `${rm(totals.raised + totals.matched)} raised`,
        ` · ${totals.fans ? `${totals.fans} ${totals.fans === 1 ? "fan" : "fans"}` : "no fans yet"}`)));
}

// A waiting-day milestone is this pet's "date": fans mark it together, the way they mark a birthday.
const markText = (m) => (m.inDays > 0 ? `Day ${m.day} in ${m.inDays} ${m.inDays === 1 ? "day" : "days"}` : m.inDays === 0 ? `Day ${m.day} today` : `Day ${m.day} this week`);

// The demo has no login. A visitor sees the page as a fan would; the rescuer's tools appear only
// after switching, so the two roles are not mixed on one screen.
function setRole(role) {
  document.body.dataset.role = role;
  try { sessionStorage.setItem("oshipaw-role", role); } catch { /* private mode: keep it for this page only */ }
}
try { setRole(sessionStorage.getItem("oshipaw-role") === "rescuer" ? "rescuer" : "fan"); } catch { setRole("fan"); }
function roleBar(redraw) {
  const rescuer = document.body.dataset.role === "rescuer";
  return h("p", { class: "role-bar", role: "status" },
    h("span", {}, rescuer
      ? "Rescuer view: you can post updates, answer questions, edit the story, plan live sessions and mark a pet as adopted."
      : "You are seeing this page as a fan."),
    h("button", { class: "linkish", type: "button", onclick: () => { setRole(rescuer ? "fan" : "rescuer"); redraw(); } },
      rescuer ? "Back to the fan view" : "Switch to the rescuer's view (demo)"));
}

// ---------- fan page ----------
async function viewPet(id, created, markRead = true) {
  const pet = await getPet(id);
  if (!pet) {
    setPage("Not found", "", h("div", { class: "empty" },
      h("h1", {}, "This fan page is not here."),
      h("p", {}, "Profiles in this demo are stored in the browser that created them."),
      h("p", {}, h("a", { href: "#/" }, "Back to all pets"))));
    return;
  }
  const f = pet.fields;
  const name = displayName(f);
  const hasPhotos = pet.photos.length > 0;
  const at = await demoNow();
  const mark = milestone(pet, at);
  const facts = [
    pet.status === "graduated" ? null : `Waiting ${waitingDays(pet, at)} ${waitingDays(pet, at) === 1 ? "day" : "days"}`,
    speciesName(f), ageText(f.Age) + " old", breedName(f),
    f.Gender === 1 ? "Male" : f.Gender === 2 ? "Female" : "Mixed group",
    f.Quantity > 1 ? `Group of ${f.Quantity}` : null,
    `Vaccinated: ${YES_NO[f.Vaccinated]}`, `Dewormed: ${YES_NO[f.Dewormed]}`, `Spayed / neutered: ${YES_NO[f.Sterilized]}`,
    stateName(f) || null,
    f.Fee > 0 ? `Adoption fee RM${f.Fee}` : "No adoption fee",
  ].filter(Boolean);

  const pct = Math.round(pet.wait.pLong * 100);
  const scored = hasPhotos
    ? h("div", { class: "scored" }, pet.photos.map((p, i) =>
        h("figure", { class: i === pet.coverIndex ? "is-cover" : "" },
          h("img", { src: p.dataUrl, alt: `Photo ${i + 1} of ${name}` }),
          h("figcaption", {}, `Appeal score ${p.score.toFixed(1)}`,
            p.animal != null && p.animal < ANIMAL_MIN ? h("div", { class: "muted" }, "No dog or cat recognised in this photo, so it is not used as the cover.") : null,
            i === pet.coverIndex ? h("div", { class: "pick" }, pet.coverPickedBy === "model" ? "Model's pick for cover" : "Cover chosen by rescuer") : null,
            i !== pet.coverIndex && pet.source === "user"
              ? h("div", {}, h("button", { class: "linkish", type: "button", onclick: async () => {
                  pet.coverIndex = i; pet.coverPickedBy = "rescuer"; pet.photoScore = p.score;
                  await putPet(pet); viewPet(id, false);
                } }, "Use as cover"))
              : null))))
    : h("p", {}, pet.source === "demo"
        ? "Demo pets use drawn illustrations, so there is no photo to score. Their starting position inside a wait group uses a placeholder value."
        : "No photo was uploaded. Profiles without photos waited longest in past data, so adding one is the single most useful edit.");

  const made = h("details", { class: "made", open: created },
    h("summary", {}, "How this page was made"),
    h("div", {},
      h("section", {}, h("h3", {}, "Cover photo"), scored,
        hasPhotos && pet.source === "demo" ? h("p", { class: "muted" }, "Demo photos: the project author's own photos of other cats, not the animal in this synthetic profile. They are here so the photo model can be seen at work. The scores were computed by the same model before the page was built.") : null,
        hasPhotos ? h("p", { class: "muted" }, "Scores come from a model trained on PetFinder.my Pawpularity data. It orders this pet's own photos, and it is the starting point for the order inside a wait group in the feed until views and support say more.") : null),
      h("section", {}, h("h3", {}, "Expected wait"),
        h("p", {}, band(pet)),
        h("div", { class: "meter", role: "img", "aria-label": `${pct} percent` }, h("span", { style: `width:${pct}%` })),
        h("p", {}, `Among past profiles like this one, about ${pct} in 100 were still waiting after 100 days.`),
        h("p", { class: "muted" }, "Learned from 2018 PetFinder.my listings in Malaysia. It orders the feed so likely long-stayers are seen first; inside a group the order is learned from views and completed support, and a pet whose care is covered moves back. It is not a forecast for this pet.")),
      h("section", {}, h("h3", {}, "Introduction"),
        h("p", {}, "Written once, at registration, by fixed sentence templates filled with the profile fields. No language model, and nothing about history, personality or health beyond what the rescuer entered.")),
      h("section", { class: "rescuer-only" }, h("h3", {}, "Rescuer controls"),
        h("p", { class: "muted" }, "The demo has no login, so these are open to anyone trying it."),
        h("p", { class: "controls" },
          pet.status === "graduated" ? null : h("button", { class: "btn btn-ghost btn-small", type: "button", onclick: async () => {
            if (confirm(`Mark ${name} as adopted? Support closes and monthly fans are asked where to move their support.`)) { await graduate(pet.id); viewPet(id, false); }
          } }, "Mark as adopted"),
          pet.source === "user" ? h("button", { class: "btn btn-danger btn-small", type: "button", onclick: async () => {
            if (confirm(`Remove the fan page for ${name}? This cannot be undone.`)) {
              for (const u of (await allUpdates()).filter((x) => x.petId === pet.id)) await deleteFrom("updates", u.id);
              for (const t of (await allTalk()).filter((x) => x.petId === pet.id)) await deleteFrom("talk", t.id);
              await deletePet(pet.id); location.hash = "#/";
            }
          } }, "Remove this profile") : null))));

  const panel = await supportPanel(pet, () => viewPet(id, false));
  // After the rescuer posts, the page redraws without marking the news as read, so the demo can show how it reaches a fan.
  const updates = await updatesSection(pet, () => viewPet(id, false, false).then(refreshNavCount));
  if (markRead) { await markSeen(pet.id); await addView(pet.id); }
  const talk = await talkSection(pet, () => viewPet(id, false, false));
  const aboutNode = aboutSection(pet, () => viewPet(id, false, false), talk.ask);

  // The same rule that picks a hand-over suggestion at adoption: wait group, likeness, fewer fans.
  const alike = recommendNext(pet, await allPets(), await loadSubs()).slice(0, 3);
  const alikeSection = alike.length ? h("section", { class: "alike" },
    h("h2", {}, pet.status === "graduated" ? `Still waiting, and like ${name}` : `Also waiting, and like ${name}`),
    h("ul", { class: "alike-list" }, alike.map((x) => h("li", {},
      h("a", { href: `#/pet/${encodeURIComponent(x.pet.id)}` },
        h("img", { src: coverUrl(x.pet), alt: "", loading: "lazy" }),
        h("span", {}, h("strong", {}, displayName(x.pet.fields)), h("span", { class: "muted" }, x.reasons.slice(0, 3).join(" · "))))))),
    h("p", { class: "muted goal-note" }, "Chosen by expected wait first, then by how alike the profiles are, then by who has fewer fans. Likeness is a defined measure over the form fields, not a learned preference.")) : null;

  setPage(name, "",
    h("a", { class: "back", href: "#/" }, "← All pets"),
    roleBar(() => viewPet(id, false, false)),
    created ? h("p", { class: "banner", role: "status" }, `The fan page for ${name} is ready. It is stored in this browser only (demo mode).`) : null,
    pet.status === "graduated" ? h("p", { class: "banner banner-party", role: "status" }, `${name} found a home. Thank you to everyone who was a fan.`) : null,
    h("article", { class: "fan", style: created ? "margin-top:1rem" : "" },
      h("div", {},
        h("div", { class: "fan-cover" },
          h("img", { src: coverUrl(pet), alt: hasPhotos ? `Cover photo of ${name}` : `Illustration of ${name}` }),
          !hasPhotos ? h("span", { class: "tag" }, pet.source === "demo" ? "Demo illustration" : "No photo yet") : pet.source === "demo" ? h("span", { class: "tag" }, "Demo photo") : null),
        pet.photos.length > 1 ? h("div", { class: "thumbs" }, pet.photos.map((p, i) => i === pet.coverIndex ? null : h("img", { src: p.dataUrl, alt: `Photo ${i + 1} of ${name}`, loading: "lazy" }))) : null),
      h("div", { class: "fan-main" },
        h("div", {}, band(pet)),
        h("h1", {}, name),
        pet.status === "graduated" ? null : await liveNotice(pet.id),
        mark ? h("div", { class: "milestone" },
          h("p", {}, h("strong", {}, mark.inDays > 0 ? `Day ${mark.day} of waiting is in ${mark.inDays} ${mark.inDays === 1 ? "day" : "days"}.` : mark.inDays === 0 ? `Today is day ${mark.day} of waiting.` : `${name} passed day ${mark.day} of waiting this week.`),
            ` Fans mark the day together so it does not go by unnoticed.`),
          h("button", { class: "btn btn-small", type: "button", onclick: () => openCheckout(pet, "treat", () => viewPet(id, false)) }, `Send a treat for day ${mark.day}`)) : null,
        h("ul", { class: "facts" }, facts.map((x) => h("li", {}, x))),
        h("nav", { class: "jump", "aria-label": "On this page" }, h("span", {}, "On this page:"),
          [["support", "Support"], ["story", "Their story"], ["updates", "Updates"], ["talk", "Questions"]].map(([part, label]) =>
            h("button", { type: "button", onclick: () => document.querySelector(`[data-part="${part}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }) }, label))),
        h("div", { class: "intro" }, pet.bio.text,
          h("p", { class: "intro-note" }, "Auto-generated from the profile fields. No details were invented.")),
        pet.note ? h("p", { class: "note" }, h("strong", {}, "From the rescuer"), pet.note) : null,
        h("div", { "data-part": "support" }, panel),
        h("div", { "data-part": "story" }, aboutNode),
        h("div", { "data-part": "updates" }, updates),
        h("div", { "data-part": "talk" }, talk.node),
        alikeSection,
        made)));
}

// ---------- registration ----------
function field(labelText, control, hint) {
  return h("label", {}, labelText, control, hint ? h("span", { class: "hint" }, hint) : null);
}
function select(name, options, value) {
  return h("select", { name }, options.map(([v, t]) => h("option", { value: v, selected: String(v) === String(value) }, t)));
}

const MIN_PHOTO_SIDE = 64;

// True when the picture has almost no variation in brightness (an empty or single-colour image).
// This only catches empty pictures. Whether a dog or cat is in the picture is checked later, by the photo model (ANIMAL_MIN).
function isBlank(chw) {
  const n = chw.length / 3;
  let sum = 0, sq = 0;
  for (let i = 0; i < n; i++) {
    const y = 0.299 * chw[i] + 0.587 * chw[n + i] + 0.114 * chw[2 * n + i];
    sum += y; sq += y * y;
  }
  const mean = sum / n;
  return Math.sqrt(Math.max(0, sq / n - mean * mean)) < 0.02;
}

async function readPhoto(file) {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} is not an image.`);
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error(`${file.name} could not be read as an image.`); }
  if (Math.min(bmp.width, bmp.height) < MIN_PHOTO_SIDE) { bmp.close?.(); throw new Error(`${file.name} is too small (under ${MIN_PHOTO_SIDE} pixels on a side).`); }
  const tensor = photoTensorData(bmp);
  if (isBlank(tensor)) { bmp.close?.(); throw new Error(`${file.name} looks blank (one flat colour), so it was left out.`); }
  const scale = Math.min(1, 720 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return { dataUrl: c.toDataURL("image/jpeg", 0.82), tensor };
}

function viewRegister() {
  const photos = [];
  const previews = h("div", { class: "previews" });
  const photoError = h("p", { class: "error", role: "alert" });
  const status = h("p", { class: "status", role: "status", "aria-live": "polite" });
  const formError = h("p", { class: "error", role: "alert" });
  const fileInput = h("input", { type: "file", accept: "image/*,video/mp4,video/webm", multiple: true, hidden: true });

  function drawPreviews() {
    previews.replaceChildren(...photos.map((p, i) => h("figure", {},
      h("img", { src: p.dataUrl, alt: `Selected photo ${i + 1}` }),
      h("button", { type: "button", "aria-label": `Remove photo ${i + 1}`, onclick: () => { photos.splice(i, 1); drawPreviews(); } }, "×"))));
  }
  async function addFiles(files) {
    photoError.textContent = "";
    const problems = [];
    for (const file of files) {
      if (photos.length >= MAX_PHOTOS) { problems.push(`Only the first ${MAX_PHOTOS} photos are kept.`); break; }
      try {
        if (file.type.startsWith("video/")) {
          // A short clip instead of photos: the photo model's best frames become the photos.
          photoError.textContent = `Looking through ${file.name} for its best moments…`;
          const clip = await analyseClip(file, { maxSeconds: 60 });
          if (!clip.picks.length) problems.push(`No usable frame was found in ${file.name}.`);
          for (const p of clip.picks) if (photos.length < MAX_PHOTOS) photos.push({ dataUrl: p.dataUrl, tensor: p.tensor });
        } else photos.push(await readPhoto(file));
      } catch (e) { problems.push(e.message); }
      drawPreviews();
    }
    photoError.textContent = problems.join(" ");
  }
  fileInput.addEventListener("change", () => { addFiles([...fileInput.files]); fileInput.value = ""; });

  const drop = h("div", { class: "drop",
    ondragover: (e) => { e.preventDefault(); drop.classList.add("over"); },
    ondragleave: () => drop.classList.remove("over"),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles([...e.dataTransfer.files]); } },
    h("p", {}, "Drop photos or a short clip here, or"),
    h("button", { class: "btn btn-ghost", type: "button", onclick: () => fileInput.click() }, "Choose photos or a clip"),
    h("p", { class: "hint" }, `Up to ${MAX_PHOTOS} photos. From a clip (MP4 or WebM, up to a minute) the three best frames are taken. Everything stays on this device. The best photo is picked as the cover.`),
    fileInput);

  const breedSelect = h("select", { name: "Breed1" });
  function fillBreeds(type) {
    breedSelect.replaceChildren(...labels.breeds[String(type)].map((b) => h("option", { value: b.id }, b.name)), h("option", { value: 0 }, "Other / not listed"));
  }
  fillBreeds(1);
  const typeSelect = select("Type", [[1, "Dog"], [2, "Cat"]], 1);
  typeSelect.addEventListener("change", () => fillBreeds(Number(typeSelect.value)));
  const colorOptions = (none) => [...(none ? [[0, "None"]] : []), ...labels.colors.map((c) => [c.id, c.name])];
  const yesNo = [[1, "Yes"], [2, "No"], [3, "Not sure"]];
  const submit = h("button", { class: "btn", type: "submit" }, "Create fan page");

  const form = h("form", { class: "reg", novalidate: true },
    h("fieldset", {}, h("legend", {}, "Photos"), drop, photoError, previews),
    h("fieldset", {}, h("legend", {}, "The basics"),
      h("div", { class: "row" },
        field("Name", h("input", { type: "text", name: "Name", maxlength: LIMITS.name, autocomplete: "off" }), "Leave empty if not named yet."),
        field("Species", typeSelect)),
      h("div", { class: "row" },
        h("div", { class: "label" }, h("label", { for: "age" }, "Age"),
          h("div", { class: "inline" },
            h("input", { id: "age", type: "number", name: "AgeValue", min: 0, max: 255, step: 1, value: 3, inputmode: "numeric", required: true }),
            select("AgeUnit", [["months", "months"], ["years", "years"]], "months"))),
        field("Gender", select("Gender", [[1, "Male"], [2, "Female"], [3, "Mixed (group)"]], 1)),
        field("How many animals", h("input", { type: "number", name: "Quantity", min: 1, max: LIMITS.quantity, step: 1, value: 1, inputmode: "numeric", required: true }), "More than 1 for a litter listed together."))),
    h("fieldset", {}, h("legend", {}, "Looks"),
      h("div", { class: "row" },
        field("Breed", breedSelect),
        field("Adult size", select("MaturitySize", [[0, "Not sure"], [1, "Small"], [2, "Medium"], [3, "Large"], [4, "Extra large"]], 2)),
        field("Fur length", select("FurLength", [[0, "Not sure"], [1, "Short"], [2, "Medium"], [3, "Long"]], 1))),
      h("div", { class: "row" },
        field("Main colour", select("Color1", colorOptions(false), 2)),
        field("Second colour", select("Color2", colorOptions(true), 0)),
        field("Third colour", select("Color3", colorOptions(true), 0)))),
    h("fieldset", {}, h("legend", {}, "Care so far"),
      h("div", { class: "row" },
        field("Vaccinated", select("Vaccinated", yesNo, 3)),
        field("Dewormed", select("Dewormed", yesNo, 3)),
        field("Spayed / neutered", select("Sterilized", yesNo, 3)),
        field("Health", select("Health", [[1, "Healthy"], [2, "Minor injury"], [3, "Serious injury"]], 1)))),
    h("fieldset", {}, h("legend", {}, "Adoption"),
      h("div", { class: "row" },
        field("Adoption fee (RM)", h("input", { type: "number", name: "Fee", min: 0, max: LIMITS.fee, step: 1, value: 0, inputmode: "numeric", required: true }), "0 if free."),
        field("Location", select("State", [...labels.states.map((s) => [s.id, s.name]), [0, "Outside Malaysia"]], labels.states[0].id))),
      field("A note from you (optional)", h("textarea", { name: "note", maxlength: LIMITS.note }), "Shown as written, under your name as rescuer. Not used by the models and not rewritten.")),
    h("fieldset", {}, h("legend", {}, "Their story, in your words (optional)"),
      h("p", { class: "hint" }, "People want to know the animal they back. These are shown exactly as you write them, next to the automatic introduction. Nothing is generated: a part you leave empty is shown as not written yet, and visitors can ask you about it."),
      ABOUT_SECTIONS.map((s) => field(s.label, h("textarea", { name: `about-${s.key}`, maxlength: s.limit, rows: 3 }), s.hint))),
    h("div", { class: "submit-row" }, submit, status),
    formError);

  function readFields() {
    const d = new FormData(form);
    const int = (k) => { const v = Number(d.get(k)); return Number.isInteger(v) ? v : NaN; };
    const errors = [];
    form.querySelectorAll(".field-error").forEach((el) => el.classList.remove("field-error"));
    const bad = (name, msg) => { errors.push(msg); form.elements[name]?.classList.add("field-error"); };

    const ageValue = int("AgeValue");
    const months = d.get("AgeUnit") === "years" ? ageValue * 12 : ageValue;
    if (!(ageValue >= 0) || d.get("AgeValue") === "") bad("AgeValue", "Enter the age as a whole number.");
    else if (months > LIMITS.ageMonths) bad("AgeValue", "Age can be at most 21 years (255 months).");
    const quantity = int("Quantity");
    if (!(quantity >= 1 && quantity <= LIMITS.quantity)) bad("Quantity", `Number of animals must be between 1 and ${LIMITS.quantity}.`);
    const fee = int("Fee");
    if (!(fee >= 0 && fee <= LIMITS.fee) || d.get("Fee") === "") bad("Fee", `Adoption fee must be between 0 and ${LIMITS.fee}.`);
    const colors = [int("Color1"), int("Color2"), int("Color3")].filter((c, i, a) => c !== 0 && a.indexOf(c) === i);

    return { errors, fields: {
      Name: String(d.get("Name") || "").trim().slice(0, LIMITS.name), Type: int("Type"), Age: months,
      Breed1: int("Breed1"), Breed2: 0, Gender: int("Gender"),
      Color1: colors[0] ?? 0, Color2: colors[1] ?? 0, Color3: colors[2] ?? 0,
      MaturitySize: int("MaturitySize"), FurLength: int("FurLength"),
      Vaccinated: int("Vaccinated"), Dewormed: int("Dewormed"), Sterilized: int("Sterilized"), Health: int("Health"),
      Quantity: quantity, Fee: fee, State: int("State"), VideoAmt: 0, PhotoAmt: photos.length,
    }, note: String(d.get("note") || "").trim().slice(0, LIMITS.note),
      about: cleanAbout(Object.fromEntries(ABOUT_SECTIONS.map((s) => [s.key, d.get(`about-${s.key}`)]))) };
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    formError.textContent = "";
    const { errors, fields, note, about } = readFields();
    if (errors.length) {
      formError.textContent = errors.join(" ");
      form.querySelector(".field-error")?.focus();
      return;
    }
    submit.disabled = true;
    try {
      status.textContent = "Loading the models (first time only)…";
      await warmUp();
      const scoredPhotos = [];
      for (const [i, p] of photos.entries()) {
        status.textContent = `Scoring photo ${i + 1} of ${photos.length}…`;
        const s = await scorePhotoFull(p.tensor);
        scoredPhotos.push({ dataUrl: p.dataUrl, score: s.score, animal: s.animal });
      }
      status.textContent = "Estimating the wait…";
      const wait = await predictWait(fields);
      let coverIndex = -1;
      // The cover is the best-scored photo in which a dog or cat is recognised; only if there is none, the best of all.
      const shows = (p) => p.animal == null || p.animal >= ANIMAL_MIN;
      const pool = scoredPhotos.some(shows) ? scoredPhotos.filter(shows) : scoredPhotos;
      scoredPhotos.forEach((p, i) => { if (pool.includes(p) && (coverIndex < 0 || p.score > scoredPhotos[coverIndex].score)) coverIndex = i; });
      const id = `pet-${crypto.randomUUID().slice(0, 8)}`;
      await putPet({
        id, source: "user", createdAt: Date.now(), fields, note, about,
        photos: scoredPhotos, coverIndex, coverPickedBy: coverIndex >= 0 ? "model" : "none",
        photoScore: coverIndex >= 0 ? scoredPhotos[coverIndex].score : null,
        wait, bio: { text: generateBio(fields, labels, id), generatedAt: Date.now(), method: "template-v1" },
      });
      location.hash = `#/pet/${id}?created=1`;
    } catch (err) {
      console.error(err);
      status.textContent = "";
      formError.textContent = err?.name === "QuotaExceededError"
        ? "This browser is out of storage space. Remove a profile or use fewer photos, then try again."
        : "Something went wrong while building the page. Nothing was saved. Please try again.";
      submit.disabled = false;
    }
  });

  setPage("Register a pet", "register",
    h("div", { class: "page-head" },
      h("h1", {}, "Register a pet"),
      h("p", {}, "Add photos and the basics. The fan page is built on this device in a few seconds: cover photo, expected wait and a short introduction.")),
    form);
}

// ---------- about ----------
function viewAbout() {
  setPage("How it works", "about",
    h("div", { class: "page-head" }, h("h1", {}, "How it works"),
      h("p", {}, "OshiPaw turns each shelter pet into a page people can follow and support, and puts the pets likely to wait longest in front.")),
    h("div", { class: "prose" },
      h("ol", { class: "steps" },
        h("li", {}, h("strong", {}, "A rescuer registers a pet. "), "Photos and a few basic fields. Nothing is uploaded: both models run in the browser."),
        h("li", {}, h("strong", {}, "The fan page builds itself. "), "A photo model picks the cover, a wait-time model estimates how long the pet may wait, and templates write a first-person introduction from the entered facts."),
        h("li", {}, h("strong", {}, "The feed puts long-stayers first, then learns. "), "Pets are grouped by expected wait. Inside a group the order follows how readily visitors support a pet once they open its page, learned from views and completed payments, starting from the photo score and giving little-seen pets the benefit of the doubt. A pet whose 30 days of care are covered moves to the back of its group. In our simulation this raised fan money by about a third over a shuffled order, at the cost of more of it going to a few pets (the top 1% took 41% instead of 32%)."),
        h("li", {}, h("strong", {}, "Fans back a pet. "), "A small monthly amount or a one-off treat. Sponsors add money to completed payments only, with monthly limits per fan, per pet, and per fan for each pet. Free cheers and accounts that cannot pay unlock nothing. In our simulation these limits reduce, but do not remove, what a rescuer could take by paying their own pets from several accounts; a real service would also need to check that payer and recipient are different people."),
        h("li", {}, h("strong", {}, "Every pet has a small goal. "), "Each page shows how much of 30 days of care the last 30 days of support covered. People give more readily when a goal looks reachable, so the goal is one pet's month, not a large campaign total. When a pet is covered, its page points to a likely long-stayer who is not. The care cost is an assumed figure in this demo. Waiting-day milestones (day 30, 100, 200, 365) are shown a week ahead so fans can mark the day. A fan's first completed payment for a pet gives a fan number that never changes; free cheers earn none."),
        h("li", {}, h("strong", {}, "The rescuer tells the whole story. "), "Next to the automatic introduction, the rescuer writes how the animal came to them, its health and medical history, its character, and what it likes. These are shown as written and are never generated. A part left empty is shown as not written yet. Visitors can ask questions and leave comments; an answered question stays on the page for the next visitor. Fans who have paid are shown with their fan number."),
        h("li", {}, h("strong", {}, "One charge, many small gifts. "), "A card payment costs a percentage plus a fixed amount, so a RM3 treat paid on its own loses about a third to the payment company. A fan can top up a balance once and pay treats and monthly support from it. My support shows the card fees met so far next to what separate charges would have cost. Unused balance can be taken back."),
        h("li", {}, h("strong", {}, "The rescuer films, the browser picks. "), "From a short clip the browser reads twelve frames, scores them with the same photo model, and offers the three best as photos, for an update or for a new profile. Empty frames are left out and blurred ones are marked down. Nothing is uploaded and no outside service is called. Frames where no dog or cat is recognised, or where it is only at the edge, are left out. The model was trained to compare photos of different pets, not frames of one clip, and a half-visible animal still gets through about a third of the time, so the rescuer makes the final choice."),
        h("li", {}, h("strong", {}, "Fans get news back. "), "The rescuer can post short updates with a photo or a video clip. One-off treats have names (a lick treat, playtime with a wand toy); they say what the gift is for, nothing is bought or shipped through the site, and one thank-you update answers everyone who gave since the last one, so a shelter films one clip a week instead of one per payment."),
        h("li", {}, h("strong", {}, "One live session for many fans. "), "About once a month a rescuer can show several pets in one live session on a channel they already use. This site carries the announcement, the questions fans send in beforehand (with votes, so the host answers the most wanted first) and a recap afterwards. It does not stream, and money is not collected in the stream: support stays on the pets' pages."),
        h("li", {}, h("strong", {}, "Adoption is a graduation. "), "When a pet finds a home, its monthly fans are paused and asked where to move their support. The suggestion favours pets likely to wait longest, then pets most like the one the fan chose (species, age, breed, size, fur, colours), then pets with few fans. On the real adoption data this kept the share of real long-stayers among suggestions at 88% (75% for a random pick) while spreading 100 fans over 84 pets instead of 73. Likeness is a defined measure, not a learned preference.")),
      h("section", {}, h("h2", {}, "Payments are simulated"),
        h("p", {}, "No payment provider is connected and no card details are asked for. Sponsors and the support shown on demo pets are made up. A real deployment would also need to stop a rescuer from paying for their own pet to collect the sponsor match.")),
      h("section", {}, h("h2", {}, "What the models are, and are not"),
        h("ul", {},
          h("li", {}, "Wait time: gradient-boosted trees trained on 14,993 PetFinder.my adoption profiles from 2018. In validation with rescuers held out, 63% of the pets it ranked in the top tenth were still waiting after 100 days, against 28% overall."),
          h("li", {}, "Cover photo: a frozen MobileNetV3 image model with a linear layer trained on 9,912 Pawpularity photos. It orders two photos correctly about 62% of the time (70% when they are far apart). The same network also says whether a dog or a cat is in the picture, using the 123 dog and cat classes it was first trained on: in our check no chart, screenshot or drawn image passed, and 97% of 1,000 real pet photos did."),
          h("li", {}, "Both are ranking aids. Neither is accurate enough to promise anything about one pet, and both reflect Malaysian listings from past years."),
          h("li", {}, "Introductions come from sentence templates, not a language model, so they cannot invent a backstory."))),
      h("section", {}, h("h2", {}, "Demo data"),
        h("p", {}, "The pets that appear at first are synthetic profiles written for this prototype. They are not real animals or real listings. Dogs are shown with drawn illustrations. Cats are shown with the project author's own photos of other cats, so that the photo model's scores and cover choice can be seen; those photos are not from PetFinder.my or the competition data. Pets you register are stored only in this browser."),
        h("p", {}, h("button", { class: "btn btn-ghost btn-small", type: "button", onclick: async () => {
          if (confirm("Remove every profile registered in this browser and restore the demo pets?")) { await resetAll(); await ensureSeeded(labels); location.hash = "#/"; }
        } }, "Reset demo data")))));
}

async function refreshNavCount() {
  const news = (await myUnseen()).length;
  document.querySelector('[data-nav="support"]').replaceChildren("My support", news ? h("span", { class: "nav-count", "aria-label": `${news} new ${news === 1 ? "update" : "updates"}` }, String(news)) : "");
}

// ---------- router ----------
async function route() {
  const [path, query] = (location.hash.slice(1) || "/").split("?");
  // A checkout left open belongs to the page being left (browser Back can change the page under it).
  document.querySelectorAll("dialog").forEach((d) => d.remove());
  try {
    if (!labels) { labels = await loadLabels(); await ensureSeeded(labels); }
    if (path === "/" || path === "") await viewFeed();
    else if (path === "/register") viewRegister();
    else if (path === "/about") viewAbout();
    else if (path === "/live") setPage("Joint live sessions", "", roleBar(route), ...(await liveListNodes(route)));
    else if (path.startsWith("/live/")) setPage("Live session", "", roleBar(route), ...(await livePageNodes(decodeURIComponent(path.slice(6)), route)));
    else if (path === "/support") setPage("My support", "support", ...(await supportPageNodes(route)));
    else if (path.startsWith("/pet/")) await viewPet(decodeURIComponent(path.slice(5)), new URLSearchParams(query || "").get("created") === "1");
    else setPage("Not found", "", h("div", { class: "empty" }, h("h1", {}, "Page not found"), h("p", {}, h("a", { href: "#/" }, "Back to all pets"))));
    await refreshNavCount();
    app.focus({ preventScroll: true });
  } catch (err) {
    console.error(err);
    setPage("Error", "", h("div", { class: "empty" }, h("h1", {}, "The page could not load."),
      h("p", {}, err?.name === "StorageBlockedError"
        ? "This demo is open in another tab that is using an older version. Close the other tab, then reload this one."
        : "Check that this browser allows site storage (private windows may block it), then reload.")));
  }
}

window.addEventListener("hashchange", route);
route();
