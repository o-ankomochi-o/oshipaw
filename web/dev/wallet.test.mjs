// Run: node --test web/dev/wallet.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { balance, cardFee, feeSummary, topUpComparison, validateTopUp } from "../js/wallet.js";

const top = (amount, over = {}) => ({ kind: "topup", status: "paid", amount, fanId: "me", at: 1, ...over });
const pay = (amount, over = {}) => ({ kind: "payment", status: "paid", mode: "treat", amount, fanId: "me", petId: "kopi", at: 2, source: "card", ...over });

test("card fee is a percentage plus a fixed amount, a little more for recurring charges", () => {
  assert.equal(cardFee(3), 1.09);
  assert.equal(cardFee(10), 1.3);
  assert.equal(cardFee(10, true), 1.37);
  assert.equal(cardFee(50), 2.5);
});

test("top-ups have a smallest and a largest amount", () => {
  assert.match(validateTopUp(NaN), /Enter an amount/);
  assert.match(validateTopUp(9), /smallest top-up is RM10/);
  assert.match(validateTopUp(501), /largest top-up is RM500/);
  assert.match(validateTopUp(20.005), /two decimal/);
  assert.equal(validateTopUp(10), null);
  assert.equal(validateTopUp(500), null);
});

test("balance counts completed top-ups, returns and gifts paid from it, for this fan only", () => {
  const ledger = [
    top(50),
    top(20, { status: "failed" }),                    // declined top-up adds nothing
    pay(5, { source: "balance" }),
    pay(10, { source: "balance", mode: "monthly" }),
    pay(5),                                           // paid by card: balance untouched
    pay(5, { source: "balance", status: "failed" }),  // failed: balance untouched
    { kind: "match", amount: 5, fanId: "me", petId: "kopi" },
    { kind: "cheer", amount: 0, fanId: "me", petId: "kopi" },
    top(100, { fanId: "other" }),
  ];
  assert.equal(balance("me", ledger), 35);
  assert.equal(balance("me", [...ledger, { kind: "refund", amount: 35, fanId: "me" }]), 0);
  assert.equal(balance("nobody", ledger), 0);
  assert.equal(balance("me", [pay(5, { source: "balance" })]), 0); // never negative
});

test("fees: what was met, against every gift charged on its own", () => {
  const ledger = [top(50), pay(5, { source: "balance" }), pay(5, { source: "balance" }), pay(3, { source: "balance" }), pay(10, { mode: "monthly" })];
  const f = feeSummary("me", ledger);
  assert.equal(f.given, 23);
  assert.equal(f.actual, 3.87);      // 2.50 on the top-up + 1.37 on the monthly card charge
  assert.equal(f.separate, 4.76);    // 1.15 + 1.15 + 1.09 + 1.37
  assert.deepEqual(feeSummary("me", []), { actual: 0, separate: 0, given: 0 });
});

test("one RM50 top-up against ten RM5 treats", () => {
  assert.deepEqual(topUpComparison(50), { once: 2.5, treats: 10, separately: 11.5 });
  assert.deepEqual(topUpComparison(20, 3), { once: 1.6, treats: 6, separately: 6.54 });
});
