// Run: node --test web/dev/goals.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { careDays, careGoal, fanImpact, goalProgress, milestone, nextUncovered, waitingDays } from "../js/goals.js";

const DAY = 86400000;
const NOW = Date.UTC(2027, 0, 15);
const pet = (id, over = {}) => ({
  id, status: "waiting", createdAt: NOW - 10 * DAY,
  fields: { Type: 1, MaturitySize: 2, Quantity: 1, Health: 1 },
  wait: { band: "longest", expectedSpeed: 3 }, ...over,
});
const paid = (petId, amount, daysAgo, fanId = "me") => ({ kind: "payment", status: "paid", petId, amount, fanId, at: NOW - daysAgo * DAY });
const match = (petId, amount, daysAgo, fanId = "me") => ({ kind: "match", petId, amount, fanId, at: NOW - daysAgo * DAY });

test("care goal depends on species, size, group and health", () => {
  assert.equal(careGoal({ Type: 2, MaturitySize: 2, Quantity: 1, Health: 1 }), 60);
  assert.equal(careGoal({ Type: 1, MaturitySize: 1, Quantity: 1, Health: 1 }), 70);
  assert.equal(careGoal({ Type: 1, MaturitySize: 4, Quantity: 1, Health: 1 }), 130);
  assert.equal(careGoal({ Type: 1, MaturitySize: 2, Quantity: 1, Health: 2 }), 120);
  assert.equal(careGoal({ Type: 2, MaturitySize: 1, Quantity: 2, Health: 1 }), 95); // 60 * 1.6 = 96
  // very large groups stop adding cost, and odd input still gives a goal
  assert.equal(careGoal({ Type: 2, Quantity: 20, Health: 1 }), careGoal({ Type: 2, Quantity: 5, Health: 1 }));
  assert.equal(careGoal({ Type: 1, MaturitySize: 9, Quantity: 0, Health: 1 }), 90);
});

test("progress counts paid support and matches in the last 30 days only", () => {
  const p = pet("a");
  const ledger = [
    paid("a", 20, 1), match("a", 10, 1),
    paid("a", 50, 31),                                        // too old
    { ...paid("a", 40, 2), status: "failed" },                // declined
    { kind: "cheer", petId: "a", amount: 0, at: NOW - DAY },  // free
    paid("b", 99, 1),                                         // another pet
    { ...paid("a", 5, 0), at: NOW + DAY },                    // after "now" on the demo clock
  ];
  const g = goalProgress(p, ledger, NOW);
  assert.deepEqual({ goal: g.goal, got: g.got, left: g.left, pct: g.pct, days: g.days, covered: g.covered },
    { goal: 90, got: 30, left: 60, pct: 33, days: 10, covered: false });
});

test("a covered goal stops at 100% and 30 days", () => {
  const g = goalProgress(pet("a"), [paid("a", 200, 1)], NOW);
  assert.equal(g.covered, true);
  assert.equal(g.left, 0);
  assert.equal(g.pct, 100);
  assert.equal(g.days, 30);
});

test("the next pet is uncovered, waiting, and from the longest-wait group first", () => {
  const pets = [
    pet("cur"),
    pet("short", { wait: { band: "shorter", expectedSpeed: 1 } }),
    pet("long-half"),
    pet("long-empty"),
    pet("long-covered"),
    pet("gone", { status: "graduated" }),
  ];
  const ledger = [paid("long-half", 45, 1), paid("long-covered", 90, 1)];
  const order = nextUncovered(pets[0], pets, ledger, NOW).map((x) => x.pet.id);
  assert.deepEqual(order, ["long-empty", "long-half", "short"]);
});

test("waiting days start at 1 and stop at adoption", () => {
  assert.equal(waitingDays(pet("a", { createdAt: NOW }), NOW), 1);
  assert.equal(waitingDays(pet("a", { createdAt: NOW - 99 * DAY }), NOW), 100);
  assert.equal(waitingDays(pet("a", { createdAt: NOW - 99 * DAY, status: "graduated", graduatedAt: NOW - 50 * DAY }), NOW), 50);
});

test("a milestone shows only when it is near, and never for an adopted pet", () => {
  const on = (day) => pet("a", { createdAt: NOW - (day - 1) * DAY });
  assert.equal(milestone(on(50), NOW), null);
  assert.deepEqual({ ...milestone(on(93), NOW), at: undefined }, { day: 100, inDays: 7, at: undefined });
  assert.equal(milestone(on(92), NOW), null);
  assert.equal(milestone(on(100), NOW).inDays, 0);
  assert.equal(milestone(on(102), NOW).inDays, -2);
  assert.equal(milestone(on(103), NOW), null);
  assert.equal(milestone({ ...on(100), status: "graduated", graduatedAt: NOW }, NOW), null);
  // the date of the milestone is the day it falls on
  assert.equal(milestone(on(97), NOW).at, NOW + 3 * DAY);
});

test("a fan's impact is their own paid support plus the matches it unlocked", () => {
  const pets = [pet("a"), pet("c", { fields: { Type: 2, Quantity: 1, Health: 1 } })];
  const ledger = [
    paid("a", 30, 40), match("a", 15, 40),           // 45 / 90 * 30 = 15 days
    paid("c", 20, 3),                                // 20 / 60 * 30 = 10 days
    paid("a", 90, 1, "someone-else"),
    { ...paid("a", 90, 1), status: "failed" },
    paid("removed", 500, 1),                         // profile no longer exists
  ];
  assert.equal(fanImpact("me", ledger, pets).days, 25);
  assert.equal(careDays(10, 0), 0);
});
