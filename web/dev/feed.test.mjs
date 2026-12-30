// Run: node --test web/dev/feed.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { feedOrder } from "../js/feed.js";

const BANDS = ["longest", "longer", "shorter"];
const pets = () => Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, photoScore: 20 + (i * 37) % 40, status: i === 5 ? "graduated" : "waiting", wait: { band: BANDS[i % 3], expectedSpeed: 2 + (i % 7) / 10 } }));
const ids = (day, shuffle) => feedOrder(pets(), day, shuffle).map((p) => p.id);

test("bands are never mixed and adopted pets are left out", () => {
  for (const day of ["2027-01-01", "2027-01-02", "2027-03-09"]) {
    const out = feedOrder(pets(), day);
    assert.equal(out.length, 59);
    const ranks = out.map((p) => BANDS.indexOf(p.wait.band));
    assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  }
});

test("the order is the same all day and changes from day to day", () => {
  assert.deepEqual(ids("2027-01-01"), ids("2027-01-01"));
  assert.notDeepEqual(ids("2027-01-01"), ids("2027-01-02"));
});

test("with no shuffle the order inside a band is the photo score", () => {
  const out = feedOrder(pets(), "2027-01-01", 0).filter((p) => p.wait.band === "longest").map((p) => p.photoScore);
  assert.deepEqual(out, [...out].sort((a, b) => b - a));
});

test("over a month, the top slot of the first band is shared but better photos lead more often", () => {
  const firsts = new Map();
  const mean = { top: 0, all: 0 };
  for (let d = 1; d <= 300; d++) {
    const top = feedOrder(pets(), `day-${d}`)[0];
    firsts.set(top.id, (firsts.get(top.id) || 0) + 1);
    mean.top += top.photoScore / 300;
  }
  const longest = pets().filter((p) => p.wait.band === "longest" && p.status !== "graduated");
  mean.all = longest.reduce((s, p) => s + p.photoScore, 0) / longest.length;
  assert.ok(firsts.size >= 8, `only ${firsts.size} different pets led the feed`);
  assert.ok(Math.max(...firsts.values()) < 150);
  assert.ok(mean.top > mean.all + 2, `${mean.top} vs ${mean.all}`);
});
