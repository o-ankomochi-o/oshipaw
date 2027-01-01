// Run: node --test web/dev/live.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { LIVE_LIMITS, liveStatus, liveSupport, orderQuestions, toggleVote, untilText, validateLink, validateLive, validateLiveQuestion } from "../js/live.js";

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const NOW = Date.UTC(2027, 0, 15, 12);
const live = (over = {}) => ({ id: "l1", title: "January visit", at: NOW + 3 * DAY, petIds: ["kopi", "nala"], link: "", note: "", recap: null, ...over });

test("links must be https, and may be left empty", () => {
  assert.equal(validateLink(""), null);
  assert.equal(validateLink("https://example.com/live"), null);
  assert.match(validateLink("http://example.com"), /https/);
  assert.match(validateLink("javascript:alert(1)"), /https/);
  assert.match(validateLink("example.com/live"), /full link/);
  assert.match(validateLink("https://example.com/" + "a".repeat(300)), /too long/);
});

test("a session needs a title, a future time and one to eight pets", () => {
  assert.equal(validateLive(live(), NOW), null);
  assert.match(validateLive(live({ title: "  " }), NOW), /title/);
  assert.match(validateLive(live({ title: "a".repeat(81) }), NOW), /under 80/);
  assert.match(validateLive(live({ at: NaN }), NOW), /date and time/);
  assert.match(validateLive(live({ at: NOW - MIN }), NOW), /future/);
  assert.match(validateLive(live({ petIds: [] }), NOW), /at least one/);
  assert.match(validateLive(live({ petIds: Array.from({ length: 9 }, (_, i) => `p${i}`) }), NOW), /at most 8/);
  assert.match(validateLive(live({ note: "a".repeat(401) }), NOW), /under 400/);
  assert.match(validateLive(live({ link: "ftp://x" }), NOW), /https/);
});

test("status moves from upcoming to live to ended, and a recap ends it at once", () => {
  const l = live({ at: NOW });
  assert.equal(liveStatus(l, NOW - MIN), "upcoming");
  assert.equal(liveStatus(l, NOW), "live");
  assert.equal(liveStatus(l, NOW + 59 * MIN), "live");
  assert.equal(liveStatus(l, NOW + 60 * MIN), "ended");
  assert.equal(liveStatus({ ...l, recap: { text: "Done." } }, NOW + MIN), "ended");
});

test("time until the session reads naturally", () => {
  assert.equal(untilText(NOW + 8 * DAY + HOUR, NOW), "in 8 days");
  assert.equal(untilText(NOW + DAY + HOUR, NOW), "tomorrow");
  assert.equal(untilText(NOW + 3 * HOUR + MIN, NOW), "in 3 hours");
  assert.equal(untilText(NOW + HOUR, NOW), "in 1 hour");
  assert.equal(untilText(NOW + 20 * MIN, NOW), "in 20 minutes");
  assert.equal(untilText(NOW + 1000, NOW), "in 1 minute");
  assert.equal(untilText(NOW - 1, NOW), "now");
});

test("two questions a person per session, no repeats, within the length limit", () => {
  const q = (over = {}) => ({ liveId: "l1", fanId: "me", text: "Is Kopi good with cats?", at: NOW, votes: ["me"], ...over });
  assert.equal(validateLiveQuestion(q(), []), null);
  assert.match(validateLiveQuestion(q({ text: " " }), []), /Write your question/);
  assert.match(validateLiveQuestion(q({ text: "a".repeat(LIVE_LIMITS.question + 1) }), []), /under 200/);
  assert.match(validateLiveQuestion(q({ text: "IS KOPI GOOD WITH CATS? " }), [q({ fanId: "ann" })]), /already asked/);
  const mine = [q({ text: "one" }), q({ text: "two" })];
  assert.match(validateLiveQuestion(q({ text: "three" }), mine), /2 questions/);
  assert.equal(validateLiveQuestion(q({ text: "three", liveId: "l2" }), mine), null);
  assert.equal(validateLiveQuestion(q({ text: "three", fanId: "ann" }), mine), null);
});

test("one vote each: a second press takes it back, and the asker's vote stays", () => {
  const q = { fanId: "ann", votes: ["ann"] };
  assert.deepEqual(toggleVote(q, "me"), ["ann", "me"]);
  assert.deepEqual(toggleVote({ ...q, votes: ["ann", "me"] }, "me"), ["ann"]);
  assert.deepEqual(toggleVote(q, "ann"), ["ann"]);
  assert.deepEqual(toggleVote({ fanId: "ann" }, "me"), ["me"]);
});

test("questions are read most wanted first, older first on a tie", () => {
  const qs = [
    { id: "b", votes: ["x"], at: 5 }, { id: "a", votes: ["x", "y", "z"], at: 9 },
    { id: "c", votes: ["x"], at: 2 }, { id: "d", at: 1 },
  ];
  assert.deepEqual(orderQuestions(qs).map((q) => q.id), ["a", "c", "b", "d"]);
});

test("support counted for a session is paid money to its pets in its two-hour window", () => {
  const l = live({ at: NOW });
  const pay = (petId, amount, at, over = {}) => ({ kind: "payment", status: "paid", petId, amount, fanId: "me", at, ...over });
  const ledger = [
    pay("kopi", 10, NOW + 5 * MIN), pay("nala", 5, NOW + 90 * MIN, { fanId: "ann" }),
    { kind: "match", petId: "kopi", amount: 10, fanId: "me", at: NOW + 5 * MIN },
    pay("kopi", 50, NOW - MIN),                         // before the start
    pay("kopi", 50, NOW + 120 * MIN),                   // after the window
    pay("oyen", 50, NOW + 5 * MIN),                     // a pet that was not in the session
    pay("kopi", 50, NOW + 5 * MIN, { status: "failed" }),
    { kind: "cheer", petId: "kopi", amount: 0, fanId: "bob", at: NOW + 5 * MIN },
  ];
  assert.deepEqual(liveSupport(l, ledger), { fans: 2, given: 15, matched: 10 });
});
