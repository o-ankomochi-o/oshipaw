// Run: node --test web/dev/talk.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ABOUT_SECTIONS, TALK_LIMITS, cleanAbout, missingSections, orderTalk, validateAnswer, validatePost } from "../js/talk.js";

const DAY = 86400000;
const NOW = Date.UTC(2027, 0, 15, 12);
const post = (over = {}) => ({ id: "x", petId: "kopi", fanId: "me", kind: "question", text: "Is he good with cats?", at: NOW, answer: null, ...over });

test("the rescuer's sections are trimmed, cut to their limit, and empty ones are dropped", () => {
  const about = cleanAbout({ story: "  Found near a market.\r\nAbout two years old.  ", health: "   ", likes: "x".repeat(999), other: "ignored" });
  assert.deepEqual(Object.keys(about), ["story", "likes"]);
  assert.equal(about.story, "Found near a market.\nAbout two years old.");
  assert.equal(about.likes.length, ABOUT_SECTIONS.find((s) => s.key === "likes").limit);
  assert.deepEqual(cleanAbout(null), {});
  assert.deepEqual(cleanAbout({ story: 42 }), { story: "42" });
});

test("sections that were not written are listed, each with a question a visitor can send", () => {
  const missing = missingSections({ story: "Known." });
  assert.deepEqual(missing.map((s) => s.key), ["health", "character", "likes"]);
  assert.equal(missing[0].ask("Kopi"), "What is known about Kopi's health?");
  assert.equal(missingSections(undefined).length, 4);
});

test("a post needs a kind and some text, within the length limit", () => {
  assert.match(validatePost(post({ kind: "shout" }), []), /question or a comment/);
  assert.match(validatePost(post({ text: "   " }), []), /Write your question/);
  assert.match(validatePost(post({ kind: "comment", text: "" }), []), /Write your comment/);
  assert.match(validatePost(post({ text: "a".repeat(TALK_LIMITS.text + 1) }), []), /under 300/);
  assert.equal(validatePost(post({ text: "a".repeat(TALK_LIMITS.text) }), []), null);
});

test("three posts a day per pet, counted per person, and no repeats", () => {
  const mine = [post({ text: "one" }), post({ text: "two" })];
  assert.equal(validatePost(post({ text: "three" }), mine), null);
  assert.match(validatePost(post({ text: "ONE " }), mine), /already posted/);
  const full = [...mine, post({ text: "three" })];
  assert.match(validatePost(post({ text: "four" }), full), /3 times a day/);
  // another pet, another person and another day are not counted
  assert.equal(validatePost(post({ text: "four", petId: "oyen" }), full), null);
  assert.equal(validatePost(post({ text: "four", fanId: "someone" }), full), null);
  assert.equal(validatePost(post({ text: "four", at: NOW + DAY }), full), null);
});

test("an answer needs text within its limit", () => {
  assert.match(validateAnswer(" "), /Write an answer/);
  assert.match(validateAnswer("a".repeat(TALK_LIMITS.answer + 1)), /under 500/);
  assert.equal(validateAnswer("Yes, he lived with two cats."), null);
});

test("answered questions come first, waiting ones oldest first, comments newest first", () => {
  const posts = [
    post({ id: "w2", at: NOW - 1 * DAY }),
    post({ id: "w1", at: NOW - 5 * DAY }),
    post({ id: "a1", at: NOW - 9 * DAY, answer: { text: "Yes.", at: NOW - 8 * DAY } }),
    post({ id: "a2", at: NOW - 7 * DAY, answer: { text: "No.", at: NOW - 2 * DAY } }),
    post({ id: "c1", kind: "comment", at: NOW - 3 * DAY }),
    post({ id: "c2", kind: "comment", at: NOW - 1 * DAY }),
  ];
  const o = orderTalk(posts);
  assert.deepEqual(o.answered.map((p) => p.id), ["a2", "a1"]);
  assert.deepEqual(o.waiting.map((p) => p.id), ["w1", "w2"]);
  assert.deepEqual(o.comments.map((p) => p.id), ["c2", "c1"]);
});
