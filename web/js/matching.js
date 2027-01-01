// Pure rules for sponsor matching and for recommending the next pet after a graduation.
// No DOM, no storage: unit-tested with `node --test web/dev/matching.test.mjs`.

import { alikeReasons, similarity } from "./similar.js";

// Synthetic sponsors for the demo. No real companies, no real money.
export const SPONSORS = [
  { id: "sp-longwait", name: "Kibble & Co. (demo sponsor)", rate: 1.0, bands: ["longest"], perPaymentCap: 10, perFanPetMonthlyCap: 20, perPetMonthlyCap: 100, perFanMonthlyCap: 40, pool: 500,
    pitch: "Doubles paid support for pets likely to wait longest." },
  { id: "sp-everyone", name: "Whisker Works (demo sponsor)", rate: 0.5, bands: ["longest", "longer", "shorter"], perPaymentCap: 5, perFanPetMonthlyCap: 10, perPetMonthlyCap: 100, perFanMonthlyCap: 40, pool: 300,
    pitch: "Adds 50% to paid support for every pet." },
];

export const LIMITS = { minAmount: 2, maxAmount: 500, cheersPerPetPerDay: 1 };

const round2 = (x) => Math.round(x * 100) / 100;
export const monthKey = (t) => new Date(t).toISOString().slice(0, 7);
export const dayKey = (t) => new Date(t).toISOString().slice(0, 10);

export function sponsorRemaining(sponsor, ledger) {
  const used = ledger.filter((e) => e.kind === "match" && e.sponsorId === sponsor.id).reduce((s, e) => s + e.amount, 0);
  return round2(Math.max(0, sponsor.pool - used));
}

export function validateAmount(amount) {
  if (!Number.isFinite(amount)) return "Enter an amount.";
  if (round2(amount) !== amount) return "Use at most two decimal places.";
  if (amount < LIMITS.minAmount) return `The smallest amount is RM${LIMITS.minAmount}.`;
  if (amount > LIMITS.maxAmount) return `The largest amount is RM${LIMITS.maxAmount}.`;
  return null;
}

/**
 * Sponsor money follows completed payments only.
 * Free cheers, failed payments and anything for an adopted pet never unlock a match,
 * so fake engagement cannot drain a sponsor pool. Monthly caps limit what one fan can unlock for one pet, what one pet can receive, and what one fan can unlock in total.
 */
export function computeMatch({ payment, pet, ledger, sponsors = SPONSORS }) {
  if (payment.kind !== "payment" || payment.status !== "paid") {
    return { amount: 0, sponsorId: null, reason: "Sponsors match completed payments only." };
  }
  if (pet.status === "graduated") return { amount: 0, sponsorId: null, reason: "This pet has been adopted." };
  let best = null;
  const why = [];
  for (const s of sponsors) {
    if (!s.bands.includes(pet.wait.band)) continue;
    const month = monthKey(payment.at);
    const mine = ledger.filter((e) => e.kind === "match" && e.sponsorId === s.id && monthKey(e.at) === month);
    const sum = (rows) => rows.reduce((total, e) => total + e.amount, 0);
    const fanPetRoom = s.perFanPetMonthlyCap - sum(mine.filter((e) => e.fanId === payment.fanId && e.petId === payment.petId));
    // Two wider caps added after the M4 abuse simulation: they bound what a ring of accounts
    // can pull towards one pet, and what one account can pull by spreading over many pets.
    const petRoom = (s.perPetMonthlyCap ?? Infinity) - sum(mine.filter((e) => e.petId === payment.petId));
    const fanRoom = (s.perFanMonthlyCap ?? Infinity) - sum(mine.filter((e) => e.fanId === payment.fanId));
    const pool = sponsorRemaining(s, ledger);
    const amount = round2(Math.max(0, Math.min(payment.amount * s.rate, s.perPaymentCap, fanPetRoom, petRoom, fanRoom, pool)));
    if (amount <= 0) {
      why.push(pool <= 0 ? `${s.name} has used up its budget.`
        : petRoom <= 0 ? `${s.name}: this pet has reached this month's sponsor limit.`
        : fanRoom <= 0 ? `${s.name}: you have reached this month's sponsor limit across all pets.`
        : `${s.name}: this month's limit per fan for this pet is reached.`);
      continue;
    }
    if (!best || amount > best.amount) best = { amount, sponsorId: s.id, sponsorName: s.name };
  }
  if (best) return { ...best, reason: `${best.sponsorName} adds RM${best.amount.toFixed(2)}.` };
  return { amount: 0, sponsorId: null, reason: why.join(" ") || "No sponsor is matching this pet right now." };
}

export function petTotals(petId, ledger) {
  const mine = ledger.filter((e) => e.petId === petId);
  const paid = mine.filter((e) => e.kind === "payment" && e.status === "paid");
  return {
    raised: round2(paid.reduce((s, e) => s + e.amount, 0)),
    matched: round2(mine.filter((e) => e.kind === "match").reduce((s, e) => s + e.amount, 0)),
    fans: new Set(paid.map((e) => e.fanId)).size,
    cheers: mine.filter((e) => e.kind === "cheer").length,
  };
}

const BAND_RANK = { longest: 2, longer: 1, shorter: 0 };

/**
 * Who should a fan's monthly support move to when their pet is adopted?
 * Long expected wait first (the wait-time model's groups), then how alike the pet is to the one
 * the fan chose (web/js/similar.js), then pets that have fewer monthly fans so far.
 * The weights were compared offline on the real adoption table (reports/recommend): against the
 * earlier species-and-age rule this keeps the share of real long-stayers and spreads fans over more pets.
 * Whether fans accept the suggestion is not known.
 */
export const RECOMMEND = { band: 2, similar: 1.5, fans: 0.3 };
export function recommendNext(graduated, pets, subs) {
  const activeByPet = new Map();
  for (const s of subs) if (s.status === "active") activeByPet.set(s.petId, (activeByPet.get(s.petId) || 0) + 1);
  return pets
    .filter((p) => p.id !== graduated.id && p.status !== "graduated")
    .map((p) => {
      const sameSpecies = p.fields.Type === graduated.fields.Type;
      const alike = similarity(graduated.fields, p.fields);
      const fans = activeByPet.get(p.id) || 0;
      const score = RECOMMEND.band * BAND_RANK[p.wait.band] + RECOMMEND.similar * alike - RECOMMEND.fans * Math.log1p(fans);
      const reasons = [];
      if (p.wait.band === "longest") reasons.push("likely to wait longest");
      else if (p.wait.band === "longer") reasons.push("may wait a while");
      if (sameSpecies) reasons.push(`also a ${p.fields.Type === 1 ? "dog" : "cat"}`);
      if (sameSpecies) reasons.push(...alikeReasons(graduated.fields, p.fields).slice(0, 1));
      if (fans === 0) reasons.push("no monthly fans yet");
      return { pet: p, score, alike, reasons };
    })
    .sort((a, b) => b.score - a.score || b.pet.wait.expectedSpeed - a.pet.wait.expectedSpeed);
}
