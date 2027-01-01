// Rescuer updates: storage actions and the UI on the fan page and on "My support".
// Text is shown exactly as written (as text nodes). No model reads or rewrites it.

import { dateText, h, petName, rm } from "./dom.js";
import { allOf, allPets, deleteFrom, getMeta, putIn, setMeta } from "./store.js";
import { analyseClip } from "./clip.js";
import { activityLine, clock } from "./highlights.js";
import * as S from "./support.js";
import { UPDATE_LIMITS, backedPetIds, giftText, isForFan, unseenUpdates, unthanked, updatesFor, validateMediaFile, validateUpdate } from "./updates.js";

const uid = () => `upd-${crypto.randomUUID().slice(0, 10)}`;
let objectUrls = [];

export const allUpdates = () => allOf("updates");

export async function markSeen(petId) {
  const seen = (await getMeta("updatesSeen")) || {};
  seen[petId] = await S.now();
  await setMeta("updatesSeen", seen);
}

export async function myUnseen() {
  const [updates, ledger, subs, seen] = await Promise.all([allUpdates(), S.ledger(), S.subs(), getMeta("updatesSeen")]);
  return unseenUpdates(updates, seen, backedPetIds(ledger, subs, S.ME));
}

async function readPhoto(file) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("That photo could not be read."); });
  const scale = Math.min(1, 960 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return { kind: "photo", dataUrl: c.toDataURL("image/jpeg", 0.82) };
}

function readVideo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      if (v.duration > UPDATE_LIMITS.videoSeconds + 0.5) reject(new Error(`Videos can be at most ${UPDATE_LIMITS.videoSeconds} seconds.`));
      else resolve({ kind: "video", blob: file, type: file.type });
    };
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That video could not be read.")); };
    v.src = url;
  });
}

async function readMedia(file) {
  const problem = validateMediaFile(file);
  if (problem) throw new Error(problem);
  return file.type.startsWith("image/") ? readPhoto(file) : readVideo(file);
}

function mediaNode(u, name) {
  if (!u.media) return null;
  if (u.media.kind === "photo") return h("img", { src: u.media.dataUrl, alt: `Photo from an update about ${name}`, loading: "lazy" });
  const url = URL.createObjectURL(u.media.blob);
  objectUrls.push(url);
  return h("video", { src: url, controls: true, preload: "metadata", playsinline: true, "aria-label": `Video from an update about ${name}` });
}

function updateNode(u, pet, { onRemove, linkPet = false, isNew = false } = {}) {
  const name = petName(pet.fields);
  const fromHome = pet.graduatedAt && u.at >= pet.graduatedAt;
  return h("article", { class: "update" },
    h("p", { class: "update-meta" },
      linkPet ? h("a", { href: `#/pet/${encodeURIComponent(pet.id)}` }, name) : null,
      h("span", {}, dateText(u.at)),
      isNew ? h("span", { class: "pill pill-new" }, "New") : null,
      u.kind === "thanks" ? h("span", { class: "pill" }, "Treat thank-you") : null,
      fromHome ? h("span", { class: "pill" }, "From the new home") : null,
      u.synthetic ? h("span", { class: "pill pill-quiet" }, "Demo") : null),
    isForFan(u, S.ME) ? h("p", { class: "update-foryou" }, "This one is for you: your support was part of it.") : null,
    u.kind === "thanks" && u.thanks ? h("p", { class: "muted" }, `Thanks to ${u.thanks.fanIds.length} ${u.thanks.fanIds.length === 1 ? "fan" : "fans"} who gave ${rm(u.thanks.amount)} since ${u.thanks.since ? dateText(u.thanks.since) : "the page opened"}${giftText(u.thanks.gifts) ? ` (${giftText(u.thanks.gifts)})` : ""}.`) : null,
    u.text ? h("p", { class: "update-text" }, u.text) : null,
    mediaNode(u, name),
    onRemove && !u.synthetic ? h("p", {}, h("button", { class: "linkish rescuer-only", type: "button", onclick: onRemove }, "Remove this update")) : null);
}

/** The "Updates" block on a fan page, with the rescuer's posting form. */
export async function updatesSection(pet, refresh) {
  objectUrls.forEach((u) => URL.revokeObjectURL(u));
  objectUrls = [];
  const [updates, ledger, at] = await Promise.all([allUpdates(), S.ledger(), S.now()]);
  const mine = updatesFor(pet.id, updates);
  const name = petName(pet.fields);
  const owed = unthanked(pet.id, ledger, updates, at);

  const text = h("textarea", { name: "text", maxlength: UPDATE_LIMITS.text, rows: 3, "aria-label": "Update text" });
  const file = h("input", { type: "file", accept: "image/*,video/mp4,video/webm", "aria-label": "Photo or short video" });
  const thanks = h("input", { type: "checkbox", name: "thanks", checked: owed.payments > 0 });
  const error = h("p", { class: "error", role: "alert" });
  const button = h("button", { class: "btn btn-small", type: "submit" }, "Post update");

  // Best moments of a clip, picked in this browser by the photo model (web/js/highlights.js).
  let chosenFrame = null; // a picked frame to post as a photo in place of the clip
  const moments = h("div", { class: "moments", "aria-live": "polite" });
  const showPicks = (result) => {
    const choose = (dataUrl) => { chosenFrame = dataUrl; showPicks(result); };
    const line = activityLine(result.activity.level, name);
    moments.replaceChildren(
      h("p", { class: "muted" }, `Read ${result.read} frames from ${clock(result.duration)} of video on this device. Frames with no dog or cat in view were left out; the photo model scored the rest.`),
      result.picks.length
        ? h("div", { class: "moment-row" }, result.picks.map((p, i) => h("button", { class: "moment", type: "button", "aria-pressed": String(chosenFrame === p.dataUrl), onclick: () => choose(chosenFrame === p.dataUrl ? null : p.dataUrl) },
            h("img", { src: p.dataUrl, alt: `Moment ${i + 1}, at ${clock(p.t)}` }),
            h("span", {}, `${clock(p.t)} · score ${p.score.toFixed(1)}${p.blurred ? " · a little blurred" : ""}`))))
        : h("p", { class: "muted" }, "No usable frame was found in this clip."),
      result.picks[0]?.unsure ? h("p", { class: "banner banner-warn" }, "No dog or cat was recognised in any frame of this clip, so these are a guess. Look before you post.") : null,
      h("p", { class: "muted" }, chosenFrame ? "This photo will be posted in place of the clip. Press it again to post the clip." : "Press a photo to post it in place of the clip, or leave them to post the clip itself."),
      line ? h("p", { class: "moment-line" }, h("span", {}, `Suggested line: “${line}”`),
        h("button", { class: "linkish", type: "button", onclick: () => { text.value = (text.value.trim() ? text.value.trim() + " " : "") + line; } }, "Add to the text"),
        h("span", { class: "muted" }, " It reflects how much the picture changed, not mood or health. Check it before posting.")) : null);
  };
  const pickButton = h("button", { class: "btn btn-ghost btn-small", type: "button", onclick: async () => {
    const clip = file.files[0];
    const problem = clip ? validateMediaFile(clip) : "Choose a video first.";
    if (problem) { error.textContent = problem; return; }
    error.textContent = "";
    pickButton.disabled = true;
    const status = h("p", { class: "muted", role: "status" }, "Loading the photo model…");
    moments.replaceChildren(status);
    try {
      showPicks(await analyseClip(clip, { maxSeconds: UPDATE_LIMITS.videoSeconds + 0.5, onProgress: (done, total) => { status.textContent = `Reading the clip: frame ${done} of ${total}…`; } }));
    } catch (err) {
      moments.replaceChildren(pickButton);
      error.textContent = err.message;
    }
    pickButton.disabled = false;
  } }, "Pick the best moments from this clip");
  file.addEventListener("change", () => {
    chosenFrame = null;
    const f = file.files[0];
    moments.replaceChildren(...(f && f.type.startsWith("video/") ? [pickButton, h("span", { class: "hint" }, " The browser looks through the clip and offers its best three frames as photos. Nothing is uploaded.")] : []));
  });

  const form = h("form", { class: "update-form", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    error.textContent = "";
    const picked = file.files[0] || null;
    const problem = validateUpdate({ text: text.value, hasMedia: !!picked });
    if (problem) { error.textContent = problem; return; }
    button.disabled = true;
    try {
      const media = chosenFrame ? { kind: "photo", dataUrl: chosenFrame } : picked ? await readMedia(picked) : null;
      const asThanks = thanks.checked && owed.payments > 0;
      await putIn("updates", {
        id: uid(), petId: pet.id, at: await S.now(), text: text.value.trim(), media,
        kind: asThanks ? "thanks" : "news",
        thanks: asThanks ? { since: owed.since, fanIds: owed.fanIds, amount: owed.amount, gifts: owed.gifts } : null,
      });
      refresh();
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
    }
  } },
    h("label", {}, "What is new?", text, h("span", { class: "hint" }, `Up to ${UPDATE_LIMITS.text} characters. Shown exactly as written.`)),
    h("label", {}, "Photo or short video (optional)", file, h("span", { class: "hint" }, `One file. Videos: MP4 or WebM, up to ${UPDATE_LIMITS.videoSeconds} seconds and ${UPDATE_LIMITS.videoBytes / 1024 / 1024} MB.`)),
    moments,
    owed.payments > 0
      ? h("label", { class: "check" }, thanks, h("span", {}, `Send as a treat thank-you to the ${owed.fanIds.length} ${owed.fanIds.length === 1 ? "fan" : "fans"} who gave ${rm(owed.amount)} since ${owed.since ? "your last thank-you" : "the page opened"}. One post thanks them all.${giftText(owed.gifts) ? ` They chose: ${giftText(owed.gifts)}.` : ""}`))
      : h("p", { class: "muted" }, "No new paid support since the last thank-you, so this will be posted as ordinary news."),
    error, button);

  return h("section", { class: "updates" },
    h("h2", {}, "Updates"),
    mine.length
      ? mine.map((u) => updateNode(u, pet, { onRemove: async () => { if (confirm("Remove this update?")) { await deleteFrom("updates", u.id); refresh(); } } }))
      : h("p", { class: "muted" }, `No updates yet. When the rescuer posts news about ${name}, fans see it here.`),
    h("details", { class: "made rescuer-only" },
      h("summary", {}, owed.payments > 0 ? `Post an update (rescuer) · ${owed.fanIds.length} to thank` : "Post an update (rescuer)"),
      h("div", {},
        h("p", { class: "muted" }, "The demo has no login, so anyone trying it can post. Updates are stored in this browser only."),
        form)));
}

/** "News from your pets" on the My support page: the newest updates on pets this fan has backed. */
export async function newsSection() {
  const [updates, ledger, subs, seen, pets] = await Promise.all([allUpdates(), S.ledger(), S.subs(), getMeta("updatesSeen"), allPets()]);
  const backed = backedPetIds(ledger, subs, S.ME);
  if (!backed.size) return null;
  const byId = new Map(pets.map((p) => [p.id, p]));
  const fresh = new Set(unseenUpdates(updates, seen, backed).map((u) => u.id));
  const rows = updates.filter((u) => backed.has(u.petId) && byId.has(u.petId)).sort((a, b) => b.at - a.at).slice(0, 6);
  return h("section", { class: "updates" },
    h("h2", {}, "News from your pets"),
    rows.length
      ? rows.map((u) => updateNode(u, byId.get(u.petId), { linkPet: true, isNew: fresh.has(u.id) }))
      : h("p", { class: "muted" }, "No news yet from the pets you support. Updates from their rescuers will appear here."));
}
