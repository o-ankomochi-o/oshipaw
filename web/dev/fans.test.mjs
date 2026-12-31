// Run: node --test web/dev/fans.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { cardSummary, fanCard, fanCards, fanOrder } from "../js/fans.js";

const pay = (fanId, petId, at, over = {}) => ({ kind: "payment", status: "paid", mode: "treat", amount: 5, fanId, petId, at, ...over });

const ledger = [
  pay("ann", "kopi", 100),
  pay("bob", "kopi", 200, { mode: "monthly" }),
  pay("me", "kopi", 300, { mode: "monthly" }),
  pay("me", "kopi", 400, { mode: "monthly" }),
  pay("me", "kopi", 350),
  pay("me", "oyen", 50),
  pay("zed", "kopi", 10, { status: "failed" }),                       // declined: earns no number
  { kind: "cheer", fanId: "cat", petId: "kopi", amount: 0, at: 1 },   // free: earns no number
  { kind: "match", fanId: "me", petId: "kopi", amount: 5, at: 300 },  // sponsor money is not a payment
];

test("fans are numbered by their first completed payment", () => {
  assert.deepEqual(fanOrder("kopi", ledger).map((x) => x.fanId), ["ann", "bob", "me"]);
  assert.deepEqual(fanOrder("nobody", ledger), []);
});

test("a card counts months and treats and keeps the first date", () => {
  assert.deepEqual(fanCard("me", "kopi", ledger), { petId: "kopi", number: 3, of: 3, since: 300, months: 2, treats: 1 });
  assert.deepEqual(fanCard("ann", "kopi", ledger), { petId: "kopi", number: 1, of: 3, since: 100, months: 0, treats: 1 });
});

test("cheers and declined payments never give a card", () => {
  assert.equal(fanCard("cat", "kopi", ledger), null);
  assert.equal(fanCard("zed", "kopi", ledger), null);
});

test("a later payment by someone else does not change an earlier fan's number", () => {
  const before = fanCard("bob", "kopi", ledger).number;
  const after = fanCard("bob", "kopi", [...ledger, pay("new", "kopi", 999)]).number;
  assert.equal(before, 2);
  assert.equal(after, 2);
});

test("ties on the same instant are ordered the same way every time", () => {
  const tie = [pay("b", "p", 5), pay("a", "p", 5)];
  assert.deepEqual(fanOrder("p", tie).map((x) => x.fanId), ["a", "b"]);
  assert.deepEqual(fanOrder("p", [...tie].reverse()).map((x) => x.fanId), ["a", "b"]);
});

test("all cards of one fan, oldest first, with a readable summary", () => {
  const cards = fanCards("me", ledger);
  assert.deepEqual(cards.map((c) => c.petId), ["oyen", "kopi"]);
  assert.equal(cardSummary(cards[1]), "monthly fan for 2 months · 1 treat");
  assert.equal(cardSummary(cards[0]), "1 treat");
  assert.deepEqual(fanCards("cat", ledger), []);
});
