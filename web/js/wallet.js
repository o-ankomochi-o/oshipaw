// Prepaid balance: one card charge, many small gifts. Pure rules: no DOM, no storage.
// Unit-tested with `node --test web/dev/wallet.test.mjs`.
//
// Why: a card payment costs a percentage plus a fixed amount. On a RM3 treat the fixed part alone
// is a third of the gift (docs/COSTS.md). A fan who tops up once pays the fixed part once.
// SIMULATED like every payment here. A real service would have to return unused balance on
// request, and holding balances can need an e-money licence; one combined charge a month is the
// alternative that avoids holding money.

// List price for cards at one payment company in Malaysia, read on 2026-12-30 (docs/COSTS.md).
export const FEE = { percent: 0.03, fixed: 1.0, recurringPercent: 0.007 };
export const TOPUP = { presets: [20, 50, 100], min: 10, max: 500 };

const round2 = (x) => Math.round(x * 100) / 100;
const paidPayment = (e) => e.kind === "payment" && e.status === "paid";

/** What the payment company keeps from one card charge. */
export const cardFee = (amount, recurring = false) => round2(amount * (FEE.percent + (recurring ? FEE.recurringPercent : 0)) + FEE.fixed);

export function validateTopUp(amount) {
  if (!Number.isFinite(amount)) return "Enter an amount.";
  if (round2(amount) !== amount) return "Use at most two decimal places.";
  if (amount < TOPUP.min) return `The smallest top-up is RM${TOPUP.min}.`;
  if (amount > TOPUP.max) return `The largest top-up is RM${TOPUP.max}.`;
  return null;
}

/** Completed top-ups, minus what was returned, minus gifts paid from the balance. Never negative. */
export function balance(fanId, ledger) {
  let b = 0;
  for (const e of ledger) {
    if (e.fanId !== fanId) continue;
    if (e.kind === "topup" && e.status === "paid") b += e.amount;
    else if (e.kind === "refund") b -= e.amount;
    else if (paidPayment(e) && e.source === "balance") b -= e.amount;
  }
  return Math.max(0, round2(b));
}

/**
 * Card fees this fan's money has actually met, and what the same gifts would have met if each
 * had been charged to the card on its own.
 */
export function feeSummary(fanId, ledger) {
  let actual = 0, separate = 0, given = 0;
  for (const e of ledger) {
    if (e.fanId !== fanId) continue;
    if (e.kind === "topup" && e.status === "paid") actual += cardFee(e.amount);
    if (!paidPayment(e)) continue;
    given += e.amount;
    const fee = cardFee(e.amount, e.mode === "monthly");
    separate += fee;
    if (e.source !== "balance") actual += fee;
  }
  return { actual: round2(actual), separate: round2(separate), given: round2(given) };
}

/** For the top-up screen: the fee on one charge against the fee on the same money as separate treats. */
export function topUpComparison(amount, treat = 5) {
  const n = Math.floor(amount / treat);
  return { once: cardFee(amount), treats: n, separately: round2(n * cardFee(treat)) };
}
