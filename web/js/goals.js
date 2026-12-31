// Care goals, waiting-day milestones and "days of care". Pure rules: no DOM, no storage.
// Unit-tested with `node --test web/dev/goals.test.mjs`.
//
// Why these exist (see docs/ENGAGEMENT_NOTES.md for sources):
// - People give more readily when a concrete goal looks reachable, and are put off when it
//   looks far away. So the goal is one pet's care for 30 days, not a large campaign total.
// - Fans mark dates together (birthdays, anniversaries). A shelter pet's dates are its waiting days.
// - Monthly givers stay when they can see what their money did, so amounts are also shown as days of care.

const DAY = 86400000;
export const WINDOW_DAYS = 30;

// ASSUMED monthly care costs in RM, for the demo only. They are not measured: a real
// deployment would let each rescuer enter their own figure.
export const CARE_COST = {
  cat: 60,
  dogBySize: { 0: 90, 1: 70, 2: 90, 3: 110, 4: 130 }, // not sure, small, medium, large, extra large
  eachExtraAnimal: 0.6, // a litter shares space and bulk food
  maxAnimalsCounted: 5,
  injuryExtra: 30,
};

const round2 = (x) => Math.round(x * 100) / 100;

/** Assumed cost of 30 days of care for this profile, in RM, rounded to RM5. */
export function careGoal(fields) {
  const base = fields.Type === 2 ? CARE_COST.cat : (CARE_COST.dogBySize[fields.MaturitySize] ?? CARE_COST.dogBySize[0]);
  const n = Math.min(Math.max(1, Math.floor(fields.Quantity || 1)), CARE_COST.maxAnimalsCounted);
  const cost = base * (1 + CARE_COST.eachExtraAnimal * (n - 1)) + (fields.Health > 1 ? CARE_COST.injuryExtra : 0);
  return Math.round(cost / 5) * 5;
}

/** Days of this pet's care that an amount pays for. */
export const careDays = (amount, goal) => (goal > 0 ? (amount / goal) * WINDOW_DAYS : 0);

/**
 * Paid support and sponsor matches in the last 30 days, against 30 days of care.
 * A rolling window, not a calendar month: nobody's bar drops to zero on the 1st.
 */
export function goalProgress(pet, ledger, at) {
  const goal = careGoal(pet.fields);
  const from = at - WINDOW_DAYS * DAY;
  const got = round2(ledger
    .filter((e) => e.petId === pet.id && e.at > from && e.at <= at && ((e.kind === "payment" && e.status === "paid") || e.kind === "match"))
    .reduce((s, e) => s + e.amount, 0));
  const left = round2(Math.max(0, goal - got));
  return { goal, got, left, pct: Math.min(100, Math.round((100 * got) / goal)), days: Math.min(WINDOW_DAYS, Math.floor(careDays(got, goal))), covered: left <= 0 };
}

const BAND_RANK = { longest: 2, longer: 1, shorter: 0 };

/**
 * When one pet's 30 days are covered, who should the next gift go to?
 * Pets still short of their goal: long expected wait first (the wait-time model's groups),
 * then whoever has the smaller share covered.
 */
export function nextUncovered(current, pets, ledger, at) {
  return pets
    .filter((p) => p.id !== current.id && p.status !== "graduated")
    .map((p) => ({ pet: p, progress: goalProgress(p, ledger, at) }))
    .filter((x) => !x.progress.covered)
    .sort((a, b) =>
      BAND_RANK[b.pet.wait.band] - BAND_RANK[a.pet.wait.band] ||
      a.progress.got / a.progress.goal - b.progress.got / b.progress.goal ||
      b.pet.wait.expectedSpeed - a.pet.wait.expectedSpeed);
}

export const MILESTONES = [30, 100, 200, 365];

/** Whole days since the page was opened; stops counting at adoption. Day 1 is the first day. */
export function waitingDays(pet, at) {
  const end = pet.status === "graduated" && pet.graduatedAt ? pet.graduatedAt : at;
  return Math.max(1, Math.floor((end - pet.createdAt) / DAY) + 1);
}

/**
 * A waiting-day milestone that is close: up to `before` days ahead, or up to `after` days past.
 * Returns { day, inDays } (inDays is 0 on the day, negative after it) or null.
 */
export function milestone(pet, at, before = 7, after = 2) {
  if (pet.status === "graduated") return null;
  const d = waitingDays(pet, at);
  for (const day of MILESTONES) {
    const inDays = day - d;
    if (inDays <= before && inDays >= -after) return { day, inDays, at: pet.createdAt + (day - 1) * DAY };
  }
  return null;
}

/** What a fan's own paid support (plus the matches it unlocked) comes to in days of care. */
export function fanImpact(fanId, ledger, pets) {
  const goalOf = new Map(pets.map((p) => [p.id, careGoal(p.fields)]));
  let days = 0;
  for (const e of ledger) {
    if (e.fanId !== fanId || !goalOf.has(e.petId)) continue;
    if ((e.kind === "payment" && e.status === "paid") || e.kind === "match") days += careDays(e.amount, goalOf.get(e.petId));
  }
  return { days: Math.floor(days) };
}
