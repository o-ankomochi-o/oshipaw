// Rules for rescuer updates ("news from the pet"). Pure: unit-tested with `node --test web/dev/updates.test.mjs`.
//
// An update is a short text with at most one photo or short video. A "thanks" update is one
// post that answers every fan who paid since the previous thanks, so a rescuer films one treat
// video for the whole batch instead of one per payment.

export const UPDATE_LIMITS = {
  text: 280,
  videoBytes: 15 * 1024 * 1024,
  videoSeconds: 30,
  videoTypes: ["video/mp4", "video/webm"],
};

export function validateUpdate({ text, hasMedia }) {
  const t = String(text ?? "").trim();
  if (!t && !hasMedia) return "Write a few words or add a photo or video.";
  if (t.length > UPDATE_LIMITS.text) return `Keep the text under ${UPDATE_LIMITS.text} characters.`;
  return null;
}

export function validateMediaFile({ type, size }) {
  if (String(type).startsWith("image/")) return null;
  if (!UPDATE_LIMITS.videoTypes.includes(type)) return "Use a photo, or a video in MP4 or WebM format.";
  if (size > UPDATE_LIMITS.videoBytes) return `Videos can be at most ${UPDATE_LIMITS.videoBytes / 1024 / 1024} MB. A short clip is enough.`;
  return null;
}

// Named treats: a label for what a one-off gift is for. Nothing is sold or shipped; the rescuer
// decides how the money is best used and answers with a thank-you update.
export const GIFTS = [
  { id: "lick", species: 2, amount: 3, label: "A lick treat" },
  { id: "wand", species: 2, amount: 5, label: "Playtime with a wand toy" },
  { id: "chew", species: 1, amount: 3, label: "A chew treat" },
  { id: "fetch", species: 1, amount: 5, label: "A game of fetch" },
  { id: "dinner", species: 0, amount: 10, label: "A special dinner" },
];
export const giftsFor = (type) => GIFTS.filter((g) => g.species === 0 || g.species === type);
export const giftText = (counts) => GIFTS.filter((g) => counts?.[g.id]).map((g) => `${counts[g.id]} × ${g.label.replace(/^A /, "").replace(/^P/, "p")}`).join(", ");

const paidFor = (petId, ledger) => ledger.filter((e) => e.petId === petId && e.kind === "payment" && e.status === "paid");

/** Paid support for this pet that no thanks update has answered yet. */
export function unthanked(petId, ledger, updates, now) {
  const last = Math.max(0, ...updates.filter((u) => u.petId === petId && u.kind === "thanks").map((u) => u.at));
  const rows = paidFor(petId, ledger).filter((e) => e.at > last && e.at <= now);
  return {
    since: last || null,
    fanIds: [...new Set(rows.map((e) => e.fanId))],
    payments: rows.length,
    gifts: rows.reduce((c, e) => (e.gift ? { ...c, [e.gift]: (c[e.gift] || 0) + 1 } : c), {}),
    amount: Math.round(rows.reduce((s, e) => s + e.amount, 0) * 100) / 100,
  };
}

/** Pets this fan has paid for or pledges to: the ones whose news they should hear about. */
export function backedPetIds(ledger, subs, fanId) {
  const ids = new Set(ledger.filter((e) => e.fanId === fanId && e.kind === "payment" && e.status === "paid").map((e) => e.petId));
  for (const s of subs) {
    if (s.fanId !== fanId) continue;
    ids.add(s.petId);
    if (s.graduatedPetId) ids.add(s.graduatedPetId);
    if (s.movedFrom) ids.add(s.movedFrom);
  }
  return ids;
}

export const updatesFor = (petId, updates) => updates.filter((u) => u.petId === petId).sort((a, b) => b.at - a.at);

/** Updates on backed pets that are newer than the fan's last visit to that pet's page. */
export function unseenUpdates(updates, seen, petIds) {
  return updates.filter((u) => petIds.has(u.petId) && u.at > (seen?.[u.petId] ?? 0)).sort((a, b) => b.at - a.at);
}

export const isForFan = (update, fanId) => update.kind === "thanks" && (update.thanks?.fanIds ?? []).includes(fanId);
