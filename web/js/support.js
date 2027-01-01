// Fan actions: simulated payments, free cheers, monthly support, graduation.
// SIMULATED: no payment provider is called and no card details are ever asked for.

import { LIMITS, computeMatch, dayKey, recommendNext, validateAmount } from "./matching.js";
import { balance, validateTopUp } from "./wallet.js";
import { allOf, allPets, getMeta, getPet, putIn, putPet, setMeta } from "./store.js";

export const ME = "me"; // the demo has no accounts: one local fan per browser
const MONTH_MS = 30 * 86400000;
const uid = (p) => `${p}-${crypto.randomUUID().slice(0, 10)}`;

// Demo clock: "Simulate next month" moves it forward so recurring support can be tested.
export async function now() {
  return Date.now() + ((await getMeta("monthOffset")) || 0) * MONTH_MS;
}

export const ledger = () => allOf("ledger");
export const subs = () => allOf("subs");

async function settle({ pet, amount, mode, at, simulateDecline, subId = null, gift = null, source = "card", failReason = null }) {
  const entries = await ledger();
  const payment = {
    id: uid("pay"), kind: "payment", mode, amount, fanId: ME, petId: pet.id, at, subId, gift, source,
    status: simulateDecline ? "failed" : "paid", processor: "simulated", ...(failReason ? { failReason } : {}),
  };
  await putIn("ledger", payment);
  const match = computeMatch({ payment, pet, ledger: entries });
  if (match.amount > 0) {
    await putIn("ledger", { id: uid("match"), kind: "match", amount: match.amount, sponsorId: match.sponsorId, sponsorName: match.sponsorName, fanId: ME, petId: pet.id, paymentId: payment.id, at });
  }
  return { payment, match };
}

export async function previewMatch(pet, amount) {
  const at = await now();
  return computeMatch({ payment: { kind: "payment", status: "paid", amount, fanId: ME, petId: pet.id, at }, pet, ledger: await ledger() });
}

// Prepaid balance: one simulated card charge that later gifts are paid from (web/js/wallet.js).
export const myBalance = async () => balance(ME, await ledger());

export async function topUp(amount, simulateDecline = false) {
  const problem = validateTopUp(amount);
  if (problem) throw new Error(problem);
  const entry = { id: uid("top"), kind: "topup", amount, fanId: ME, at: await now(), status: simulateDecline ? "failed" : "paid", processor: "simulated" };
  await putIn("ledger", entry);
  return entry;
}

// Unused balance always goes back to the fan on request.
export async function returnBalance() {
  const amount = await myBalance();
  if (amount > 0) await putIn("ledger", { id: uid("ref"), kind: "refund", amount, fanId: ME, at: await now(), processor: "simulated" });
  return amount;
}

export async function pay({ petId, amount, mode, simulateDecline = false, gift = null, source = "card" }) {
  const pet = await getPet(petId);
  if (!pet) throw new Error("This pet no longer exists.");
  if (pet.status === "graduated") throw new Error("This pet has been adopted, so support is closed.");
  const problem = validateAmount(amount);
  if (problem) throw new Error(problem);
  if (mode === "monthly" && (await subs()).some((s) => s.petId === petId && s.fanId === ME && s.status === "active")) {
    throw new Error("You already support this pet every month.");
  }
  if (source === "balance" && (await myBalance()) < amount) throw new Error("Your balance is too low for this. Top up, or pay by card.");
  const at = await now();
  const result = await settle({ pet, amount, mode, at, simulateDecline, gift: mode === "treat" ? gift : null, source });
  if (mode === "monthly" && result.payment.status === "paid") {
    const sub = { id: uid("sub"), petId, fanId: ME, amount, startedAt: at, lastBilledAt: at, status: "active", source };
    await putIn("subs", sub);
    result.sub = sub;
  }
  return result;
}

// Free and deliberately worthless to sponsors: a cheer never moves money.
export async function cheer(petId) {
  const at = await now();
  const today = (await ledger()).filter((e) => e.kind === "cheer" && e.fanId === ME && e.petId === petId && dayKey(e.at) === dayKey(at));
  if (today.length >= LIMITS.cheersPerPetPerDay) return { ok: false, reason: "You already cheered for this pet today." };
  await putIn("ledger", { id: uid("cheer"), kind: "cheer", amount: 0, fanId: ME, petId, at });
  return { ok: true };
}

export async function cancelSub(id) {
  const s = (await subs()).find((x) => x.id === id);
  if (s) await putIn("subs", { ...s, status: "cancelled", endedAt: await now() });
}

// Rescuer marks the pet as adopted. Monthly support is paused and waits for each fan's choice.
export async function graduate(petId) {
  const pet = await getPet(petId);
  if (!pet || pet.status === "graduated") return;
  const at = await now();
  await putPet({ ...pet, status: "graduated", graduatedAt: at });
  const allSubs = await subs();
  const ranked = recommendNext(pet, await allPets(), allSubs);
  for (const s of allSubs.filter((x) => x.petId === petId && x.status === "active")) {
    await putIn("subs", { ...s, status: "awaiting-choice", pausedAt: at, graduatedPetId: petId, suggestedPetId: ranked[0]?.pet.id ?? null });
  }
}

export async function suggestionsFor(sub) {
  const from = await getPet(sub.graduatedPetId);
  return from ? recommendNext(from, await allPets(), await subs()) : [];
}

// Moving support is always the fan's decision; nothing is re-billed until they confirm.
export async function moveSub(id, toPetId) {
  const s = (await subs()).find((x) => x.id === id);
  const to = await getPet(toPetId);
  if (!s || s.status !== "awaiting-choice" || !to || to.status === "graduated") throw new Error("This support can no longer be moved there.");
  await putIn("subs", { ...s, status: "active", petId: toPetId, movedFrom: s.graduatedPetId, movedAt: await now() });
}

export async function simulateNextMonth() {
  await setMeta("monthOffset", ((await getMeta("monthOffset")) || 0) + 1);
  const at = await now();
  const billed = [];
  for (const s of (await subs()).filter((x) => x.fanId === ME && x.status === "active")) {
    const pet = await getPet(s.petId);
    if (!pet || pet.status === "graduated") continue;
    // A pledge paid from the balance is not taken when the balance is short: nothing is charged to a card behind the fan's back.
    const short = s.source === "balance" && (await myBalance()) < s.amount;
    billed.push(await settle({ pet, amount: s.amount, mode: "monthly", at, simulateDecline: short, subId: s.id, source: s.source || "card", failReason: short ? "balance" : null }));
    if (!short) await putIn("subs", { ...s, lastBilledAt: at });
  }
  return billed;
}
