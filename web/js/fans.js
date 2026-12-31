// Fan recognition: a fan number per pet and how long someone has been a fan. Pure rules.
// Unit-tested with `node --test web/dev/fans.test.mjs`.
//
// Surveys of people who back monthly report that being recognised matters more to them than to
// one-off backers (docs/ENGAGEMENT_NOTES.md). So a fan gets a small, permanent place in a pet's
// story. Numbers come from completed payments only: free cheers and declined payments earn
// nothing, so a number cannot be farmed, and it is kept after the pet is adopted.

const isPaid = (e) => e.kind === "payment" && e.status === "paid";

/** Fans of one pet in the order of their first completed payment. */
export function fanOrder(petId, ledger) {
  const first = new Map();
  for (const e of ledger) {
    if (e.petId !== petId || !isPaid(e)) continue;
    if (!first.has(e.fanId) || e.at < first.get(e.fanId)) first.set(e.fanId, e.at);
  }
  return [...first.entries()].sort((a, b) => a[1] - b[1] || String(a[0]).localeCompare(String(b[0]))).map(([fanId, since]) => ({ fanId, since }));
}

/**
 * One fan's standing with one pet, or null if they never completed a payment for it.
 * number: 1 for the first fan. months: completed monthly payments. treats: completed one-off gifts.
 */
export function fanCard(fanId, petId, ledger) {
  const order = fanOrder(petId, ledger);
  const i = order.findIndex((x) => x.fanId === fanId);
  if (i < 0) return null;
  const mine = ledger.filter((e) => e.petId === petId && e.fanId === fanId && isPaid(e));
  return {
    petId, number: i + 1, of: order.length, since: order[i].since,
    months: mine.filter((e) => e.mode === "monthly").length,
    treats: mine.filter((e) => e.mode !== "monthly").length,
  };
}

/** Every pet a fan has a card for, oldest first. */
export function fanCards(fanId, ledger) {
  const petIds = [...new Set(ledger.filter((e) => e.fanId === fanId && isPaid(e)).map((e) => e.petId))];
  return petIds.map((id) => fanCard(fanId, id, ledger)).sort((a, b) => a.since - b.since);
}

/** "monthly fan for 3 months · 2 treats" */
export function cardSummary(card) {
  const parts = [];
  if (card.months) parts.push(`monthly fan for ${card.months} ${card.months === 1 ? "month" : "months"}`);
  if (card.treats) parts.push(`${card.treats} ${card.treats === 1 ? "treat" : "treats"}`);
  return parts.join(" · ");
}
