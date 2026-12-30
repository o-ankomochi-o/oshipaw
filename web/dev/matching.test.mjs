// Run: node --test web/dev/matching.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { SPONSORS, computeMatch, petTotals, recommendNext, sponsorRemaining, validateAmount } from "../js/matching.js";

const T = Date.UTC(2027, 0, 15);
const pet = (id, band, extra = {}) => ({ id, status: "waiting", wait: { band, expectedSpeed: band === "longest" ? 3.3 : band === "longer" ? 2.7 : 2 }, fields: { Type: 1, Age: 24 }, ...extra });
const pay = (o = {}) => ({ id: "p", kind: "payment", status: "paid", amount: 10, fanId: "me", petId: "a", at: T, ...o });
const matchEntry = (o = {}) => ({ kind: "match", sponsorId: "sp-longwait", fanId: "me", petId: "a", amount: 10, at: T, ...o });

test("a paid payment for a long-wait pet is doubled up to the per-payment cap", () => {
  assert.equal(computeMatch({ payment: pay({ amount: 5 }), pet: pet("a", "longest"), ledger: [] }).amount, 5);
  const m = computeMatch({ payment: pay({ amount: 50 }), pet: pet("a", "longest"), ledger: [] });
  assert.equal(m.amount, 10);
  assert.equal(m.sponsorId, "sp-longwait");
});

test("pets outside the long-wait band get the 50% sponsor", () => {
  const m = computeMatch({ payment: pay({ amount: 6 }), pet: pet("a", "shorter"), ledger: [] });
  assert.equal(m.amount, 3);
  assert.equal(m.sponsorId, "sp-everyone");
});

test("free cheers and failed payments never unlock sponsor money", () => {
  assert.equal(computeMatch({ payment: { kind: "cheer", fanId: "me", petId: "a", at: T }, pet: pet("a", "longest"), ledger: [] }).amount, 0);
  assert.equal(computeMatch({ payment: pay({ status: "failed" }), pet: pet("a", "longest"), ledger: [] }).amount, 0);
});

test("one fan cannot unlock more than the monthly cap for one pet", () => {
  const ledger = [matchEntry(), matchEntry()]; // RM20 from sp-longwait already this month
  const m = computeMatch({ payment: pay(), pet: pet("a", "longest"), ledger });
  assert.equal(m.sponsorId, "sp-everyone"); // falls back to the other sponsor
  assert.equal(m.amount, 5);
  const full = [...ledger, matchEntry({ sponsorId: "sp-everyone", amount: 5 }), matchEntry({ sponsorId: "sp-everyone", amount: 5 })];
  assert.equal(computeMatch({ payment: pay(), pet: pet("a", "longest"), ledger: full }).amount, 0);
});

test("the cap is per fan, per pet and per month", () => {
  const ledger = [matchEntry(), matchEntry()];
  assert.equal(computeMatch({ payment: pay({ fanId: "other" }), pet: pet("a", "longest"), ledger }).amount, 10);
  assert.equal(computeMatch({ payment: pay({ petId: "b" }), pet: pet("b", "longest"), ledger }).amount, 10);
  assert.equal(computeMatch({ payment: pay({ at: Date.UTC(2027, 1, 15) }), pet: pet("a", "longest"), ledger }).amount, 10);
});

test("a sponsor never pays beyond its pool", () => {
  const s = [{ ...SPONSORS[0], pool: 14 }];
  const ledger = [matchEntry({ fanId: "x", amount: 10 })];
  assert.equal(sponsorRemaining(s[0], ledger), 4);
  assert.equal(computeMatch({ payment: pay(), pet: pet("a", "longest"), ledger, sponsors: s }).amount, 4);
  const empty = [...ledger, matchEntry({ fanId: "y", amount: 4 })];
  const m = computeMatch({ payment: pay(), pet: pet("a", "longest"), ledger: empty, sponsors: s });
  assert.equal(m.amount, 0);
  assert.match(m.reason, /used up its budget/);
});

test("adopted pets are not matched", () => {
  assert.equal(computeMatch({ payment: pay(), pet: pet("a", "longest", { status: "graduated" }), ledger: [] }).amount, 0);
});

test("amount validation", () => {
  assert.equal(validateAmount(10), null);
  assert.ok(validateAmount(1));
  assert.ok(validateAmount(501));
  assert.ok(validateAmount(NaN));
  assert.ok(validateAmount(3.333));
});

test("totals count paid payments only", () => {
  const ledger = [pay(), pay({ fanId: "f2", amount: 5 }), pay({ status: "failed", amount: 99 }), matchEntry(), { kind: "cheer", petId: "a", fanId: "me", at: T }];
  assert.deepEqual(petTotals("a", ledger), { raised: 15, matched: 10, fans: 2, cheers: 1 });
});

test("recommendation prefers long-wait pets, then the same species, and skips adopted pets", () => {
  const grad = pet("g", "shorter", { fields: { Type: 2, Age: 6 }, status: "graduated" });
  const pets = [
    grad,
    pet("dog-long", "longest", { fields: { Type: 1, Age: 60 } }),
    pet("cat-long", "longest", { fields: { Type: 2, Age: 8 } }),
    pet("cat-short", "shorter", { fields: { Type: 2, Age: 6 } }),
    pet("gone", "longest", { fields: { Type: 2, Age: 6 }, status: "graduated" }),
  ];
  const r = recommendNext(grad, pets, []);
  assert.deepEqual(r.map((x) => x.pet.id), ["cat-long", "dog-long", "cat-short"]);
  // a pet that already has many monthly fans yields to an equally suitable one
  const twins = [grad, pet("c1", "longest", { fields: { Type: 2, Age: 8 } }), pet("c2", "longest", { fields: { Type: 2, Age: 8 } })];
  const subs = [1, 2, 3].map((i) => ({ id: `s${i}`, petId: "c1", status: "active" }));
  assert.equal(recommendNext(grad, twins, subs)[0].pet.id, "c2");
});

test("one pet cannot collect more than the per-pet monthly cap from a sponsor, whoever pays", () => {
  const ledger = Array.from({ length: 10 }, (_, i) => matchEntry({ fanId: `ring-${i}`, amount: 10 })); // RM100 already
  const m = computeMatch({ payment: pay({ fanId: "ring-10" }), pet: pet("a", "longest"), ledger });
  assert.equal(m.sponsorId, "sp-everyone"); // first sponsor is capped for this pet; the 50% sponsor still applies
  assert.equal(m.amount, 5);
  const other = computeMatch({ payment: pay({ fanId: "ring-10", petId: "b" }), pet: pet("b", "longest"), ledger });
  assert.equal(other.sponsorId, "sp-longwait");
});

test("one fan cannot unlock more than the per-fan monthly cap by spreading over many pets", () => {
  const ledger = ["a", "b"].map((petId) => matchEntry({ petId, amount: 20 })); // RM40 already, on two pets
  const m = computeMatch({ payment: pay({ petId: "c" }), pet: pet("c", "longest"), ledger });
  assert.equal(m.sponsorId, "sp-everyone");
  const nextMonth = computeMatch({ payment: pay({ petId: "c", at: Date.UTC(2027, 1, 15) }), pet: pet("c", "longest"), ledger });
  assert.equal(nextMonth.sponsorId, "sp-longwait");
});
