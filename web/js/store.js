// Profiles live in this browser only (IndexedDB). The demo has no server and no accounts.

import { generateBio } from "./bio.js";
import { SEED_ABOUT, SEED_LIVES, SEED_LIVE_QUESTIONS, SEED_TALK } from "./demo-content.js";
import { computeMatch } from "./matching.js";
import { getWaitMeta, summarizeWait } from "./models.js";

const DB_NAME = "oshipaw";
const STORE = "pets";
const WEB_ROOT = new URL("../", import.meta.url);

let dbPromise = null;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 4);
      req.onupgradeneeded = (e) => {
        const d = req.result;
        if (e.oldVersion < 1) {
          d.createObjectStore(STORE, { keyPath: "id" });
          d.createObjectStore("meta");
        }
        if (e.oldVersion < 2) {
          d.createObjectStore("ledger", { keyPath: "id" }); // payments, sponsor matches, free cheers
          d.createObjectStore("subs", { keyPath: "id" }); // monthly support
        }
        if (e.oldVersion < 3) d.createObjectStore("updates", { keyPath: "id" }); // rescuer news and thank-you posts
        if (e.oldVersion < 4) d.createObjectStore("talk", { keyPath: "id" }); // questions and comments, with the rescuer's answers
      };
      req.onsuccess = () => {
        // If a newer version of the demo opens in another tab, let go so that tab is not left waiting.
        req.result.onversionchange = () => { req.result.close(); dbPromise = null; };
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
      // Another tab still holds the older storage format open; the upgrade cannot start until it closes.
      const blocked = () => { dbPromise = null; reject(Object.assign(new Error("storage is open in another tab"), { name: "StorageBlockedError" })); };
      req.onblocked = blocked;
      // A request queued behind another tab's pending upgrade gets no event at all, so also give up after a while.
      const timer = setTimeout(blocked, 5000);
      req.addEventListener("success", () => clearTimeout(timer));
      req.addEventListener("error", () => clearTimeout(timer));
    });
  }
  return dbPromise;
}

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const getPet = (id) => tx(STORE, "readonly", (s) => s.get(id));
export const putPet = (pet) => tx(STORE, "readwrite", (s) => s.put(pet));
export const deletePet = (id) => tx(STORE, "readwrite", (s) => s.delete(id));
export const allPets = () => tx(STORE, "readonly", (s) => s.getAll());

export async function loadLabels() {
  const r = await fetch(new URL("data/labels.json", WEB_ROOT));
  if (!r.ok) throw new Error("Could not load form options.");
  return r.json();
}

// How long a few demo pets have been listed, so waiting-day milestones can be seen. Made up, like the pets.
const SEED_WAITING_DAYS = { "demo-03": 97, "demo-06": 28, "demo-11": 143 };

// Demo pets: synthetic profiles, scored offline by the real wait-time model (see src/build_web_assets.py).
export async function ensureSeeded(labels) {
  const seeded = await tx("meta", "readonly", (s) => s.get("seeded"));
  if (seeded) { await seedUpdates(); await seedStories(); return seedLives(); }
  const [seed, meta] = await Promise.all([
    fetch(new URL("data/seed.json", WEB_ROOT)).then((r) => r.json()),
    getWaitMeta(),
  ]);
  const now = Date.now();
  for (const [i, p] of seed.pets.entries()) {
    const { id, proba, photoScore, photos = [], coverIndex = -1, ...fields } = p;
    await putPet({
      id, source: "demo", createdAt: now - (SEED_WAITING_DAYS[id] ?? 12 + ((i * 23) % 70)) * 86400000,
      fields, note: "",
      // Demo cats carry the author's own photos of other cats, scored offline by the shipped photo model.
      photos: photos.map((x) => ({ dataUrl: new URL(x.file, WEB_ROOT).href, score: x.score })),
      coverIndex, coverPickedBy: photos.length ? "model" : "none", photoScore,
      wait: summarizeWait(proba, meta),
      bio: { text: generateBio(fields, labels, id), generatedAt: now, method: "template-v1" },
    });
  }
  await seedSupportHistory(await allPets(), now);
  await tx("meta", "readwrite", (s) => s.put(true, "seeded"));
  await seedUpdates();
  await seedStories();
  await seedLives();
}

// Synthetic joint live sessions: one past with a recap, one coming up with questions.
async function seedLives() {
  if (await tx("meta", "readonly", (s) => s.get("seededLives"))) return;
  const now = Date.now();
  const ids = new Set((await allPets()).map((p) => p.id));
  const lives = ((await tx("meta", "readonly", (s) => s.get("lives"))) || []).filter((l) => !l.synthetic);
  for (const s of SEED_LIVES) {
    const d = new Date(now + s.days * 86400000);
    d.setHours(s.hour, 0, 0, 0);
    lives.push({ id: s.id, title: s.title, at: d.getTime(), link: "", note: s.note, petIds: s.petIds.filter((id) => ids.has(id)), synthetic: true,
      recap: s.recap ? { text: s.recap, link: "", at: d.getTime() + 3600000 } : null });
  }
  await tx("meta", "readwrite", (s) => s.put(lives, "lives"));
  for (const [i, [liveId, daysAgo, fanId, text, voters]] of SEED_LIVE_QUESTIONS.entries()) {
    await putIn("talk", { id: `seed-liveq-${i + 1}`, kind: "live", liveId, petId: null, fanId, text, at: now - daysAgo * 86400000, votes: [fanId, ...voters], synthetic: true });
  }
  await tx("meta", "readwrite", (s) => s.put(true, "seededLives"));
}

// Synthetic rescuer accounts and a few questions and comments (web/js/demo-content.js).
async function seedStories() {
  if (await tx("meta", "readonly", (s) => s.get("seededStories"))) return;
  const now = Date.now();
  const pets = await allPets();
  for (const pet of pets) {
    if (pet.source === "demo" && !pet.about && SEED_ABOUT[pet.id]) await putPet({ ...pet, about: SEED_ABOUT[pet.id] });
  }
  for (const [i, [petId, daysAgo, fanId, kind, text, answer, answerDaysAgo]] of SEED_TALK.entries()) {
    if (!pets.some((p) => p.id === petId)) continue;
    await putIn("talk", {
      id: `seed-talk-${i + 1}`, petId, fanId, kind, text, at: now - daysAgo * 86400000, synthetic: true,
      answer: answer ? { text: answer, at: now - answerDaysAgo * 86400000 } : null,
    });
  }
  await tx("meta", "readwrite", (s) => s.put(true, "seededStories"));
}

// Synthetic rescuer updates for a few demo pets (text only, written for this prototype).
const SEED_UPDATES = [
  ["demo-03", 9, "news", "Kopi has learned that the vet scale is not scary. He stood on it by himself today."],
  ["demo-03", 2, "thanks", "Thank you for the treats. Kopi had a chew after his walk and then slept in the sun for an hour."],
  ["demo-01", 5, "news", "Biscuit met the new volunteers this week and carried his rope toy to every one of them."],
  ["demo-07", 6, "news", "Pandan has moved to the quiet room by the window. She watches the birds most of the morning."],
  ["demo-12", 3, "news", "Kaya and Roti still sleep in one pile. They have started to come out when visitors sit on the floor."],
];

async function seedUpdates() {
  if (await tx("meta", "readonly", (s) => s.get("seededUpdates"))) return;
  const [pets, ledger] = await Promise.all([allPets(), tx("ledger", "readonly", (s) => s.getAll())]);
  const now = Date.now();
  for (const [i, [petId, daysAgo, kind, text]] of SEED_UPDATES.entries()) {
    if (!pets.some((p) => p.id === petId)) continue;
    const at = now - daysAgo * 86400000;
    const paid = ledger.filter((e) => e.petId === petId && e.kind === "payment" && e.status === "paid" && e.at <= at);
    await putIn("updates", {
      id: `seed-upd-${i + 1}`, petId, at, text, media: null, kind, synthetic: true,
      thanks: kind === "thanks" ? { since: null, fanIds: [...new Set(paid.map((e) => e.fanId))], amount: paid.reduce((s, e) => s + e.amount, 0), gifts: {} } : null,
    });
  }
  await tx("meta", "readwrite", (s) => s.put(true, "seededUpdates"));
}

// Synthetic support history from made-up fans, so demo pages are not empty.
// Sponsor matches are produced by the same rule the live checkout uses.
async function seedSupportHistory(pets, now) {
  const ledger = [];
  let n = 0;
  for (const [i, pet] of pets.entries()) {
    const fans = (i * 7 + 3) % 5; // 0-4 synthetic fans per pet, fixed
    for (let k = 0; k < fans; k++) {
      const payment = {
        id: `seed-pay-${++n}`, kind: "payment", mode: k === 0 ? "monthly" : "treat", status: "paid", synthetic: true,
        amount: [5, 3, 10, 5][k % 4], fanId: `demo-fan-${(i * 3 + k) % 9}`, petId: pet.id, at: now - (k + 1) * 3 * 86400000,
      };
      ledger.push(payment);
      const m = computeMatch({ payment, pet, ledger });
      if (m.amount > 0) ledger.push({ id: `seed-match-${n}`, kind: "match", synthetic: true, amount: m.amount, sponsorId: m.sponsorId, sponsorName: m.sponsorName, fanId: payment.fanId, petId: pet.id, paymentId: payment.id, at: payment.at });
    }
    for (let c = 0; c < (i * 5 + 2) % 9; c++) ledger.push({ id: `seed-cheer-${++n}`, kind: "cheer", synthetic: true, amount: 0, fanId: `demo-fan-${c}`, petId: pet.id, at: now - c * 86400000 });
  }
  for (const e of ledger) await putIn("ledger", e);
}

export async function resetAll() {
  for (const name of [STORE, "meta", "ledger", "subs", "updates", "talk"]) await tx(name, "readwrite", (s) => s.clear());
}

export const allOf = (store) => tx(store, "readonly", (s) => s.getAll());
export const putIn = (store, value) => tx(store, "readwrite", (s) => s.put(value));
export const deleteFrom = (store, id) => tx(store, "readwrite", (s) => s.delete(id));
export const getMeta = (key) => tx("meta", "readonly", (s) => s.get(key));
export const setMeta = (key, value) => tx("meta", "readwrite", (s) => s.put(value, key));

export { feedOrder, feedOrderLearned } from "./feed.js";

// Views of each fan page: the log the learned feed order reads. Demo pets start with a made-up
// 60 views each so their seeded support has something to be a rate of (docs/SYNTHETIC_DATA.md).
export const DEMO_VIEWS = 60;
export async function addView(petId) {
  const views = (await getMeta("views")) || {};
  views[petId] = (views[petId] || 0) + 1;
  await setMeta("views", views);
}
export async function viewStats(pets, ledger) {
  const views = (await getMeta("views")) || {};
  const supports = new Map();
  for (const e of ledger) if (e.kind === "payment" && e.status === "paid") supports.set(e.petId, (supports.get(e.petId) || 0) + 1);
  return new Map(pets.map((p) => [p.id, { views: (views[p.id] || 0) + (p.source === "demo" ? DEMO_VIEWS : 0), supports: supports.get(p.id) || 0 }]));
}
