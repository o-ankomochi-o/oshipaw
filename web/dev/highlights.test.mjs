// Run: node --test web/dev/highlights.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { HL, activity, activityLine, clock, frameStats, motionBetween, pickHighlights } from "../js/highlights.js";

// An 8 x 8 test frame: every channel takes the value given for the pixel.
const frame = (fn, size = 8) => {
  const n = size * size, out = new Float32Array(3 * n);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = fn(x, y); for (let c = 0; c < 3; c++) out[c * n + y * size + x] = v; }
  return out;
};
const f = (t, score, over = {}) => ({ t, score, sd: 0.2, sharp: 0.1, ...over });

test("a flat frame has no spread and no edges; a checkerboard has both", () => {
  const flat = frameStats(frame(() => 0.5));
  assert.ok(flat.sd < 1e-6 && flat.sharp < 1e-6);
  const board = frameStats(frame((x, y) => (x + y) % 2));
  assert.ok(Math.abs(board.sd - 0.5) < 1e-6);
  assert.ok(Math.abs(board.sharp - 1) < 1e-6);
  // a soft ramp has spread but much weaker edges than the checkerboard
  const ramp = frameStats(frame((x) => x / 7));
  assert.ok(ramp.sd > 0.2 && ramp.sharp < 0.1);
});

test("motion is zero for the same frame and grows with the change", () => {
  const a = frame((x) => x / 7), b = frame((x) => 1 - x / 7), c = frame((x) => x / 7 + 0.1);
  assert.equal(motionBetween(a, a), 0);
  assert.ok(Math.abs(motionBetween(a, c) - 0.1) < 1e-6);
  assert.ok(motionBetween(a, b) > motionBetween(a, c));
});

test("the best-scored frames are picked, but not three from the same moment", () => {
  const frames = [f(1, 50), f(1.5, 49), f(2, 48), f(10, 40), f(20, 30), f(28, 20)];
  const picks = pickHighlights(frames, 30);
  assert.deepEqual(picks.map((p) => p.t), [1, 10, 20]);       // 1.5 s and 2 s are within 3.6 s of the first pick
  assert.deepEqual(picks.map((p) => p.key), [50, 40, 30]);
});

test("when the clip is too short for gaps, the list is filled with the next best frames", () => {
  const picks = pickHighlights([f(0.2, 10), f(0.4, 30), f(0.6, 20)], 1);
  assert.deepEqual(picks.map((p) => p.t), [0.4, 0.6, 0.2]);
});

test("empty frames are never picked, and a blurred frame loses points", () => {
  const frames = [f(2, 90, { sd: 0.001 }), f(8, 50, { sharp: 0.01 }), f(14, 45), f(20, 44), f(26, 30)];
  const picks = pickHighlights(frames, 30);
  assert.ok(!picks.some((p) => p.t === 2));
  assert.deepEqual(picks.map((p) => p.t), [14, 20, 8]);       // 50 - 8 = 42, so the blurred frame drops to third
  assert.equal(picks[2].blurred, true);
  assert.equal(picks[2].key, 50 - HL.softPenalty);
  assert.deepEqual(pickHighlights([f(1, 10, { sd: 0 })], 5), []);
  assert.deepEqual(pickHighlights([f(1, NaN)], 5), []);
});

test("activity is read from the mean change between frames", () => {
  assert.equal(activity([]).level, "unknown");
  assert.equal(activity([0.001, 0.004, 0.01]).level, "still");
  assert.equal(activity([0.02, 0.03, 0.04]).level, "some");
  assert.equal(activity([0.08, 0.1, 0.06]).level, "lively");
  assert.equal(activityLine("still", "Kopi"), "Kopi was resting for most of this clip.");
  assert.equal(activityLine("unknown", "Kopi"), "");
});

test("clock text", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(7.9), "0:07");
  assert.equal(clock(75), "1:15");
});

test("frames with no dog or cat in view are left out, and a plainly visible animal ranks higher", () => {
  const frames = [f(2, 60, { animal: 0.05 }), f(10, 45, { animal: 0.2 }), f(18, 44, { animal: 0.9 }), f(26, 30, { animal: 0.6 })];
  const picks = pickHighlights(frames, 30);
  assert.ok(!picks.some((p) => p.t === 2));                     // best score, but nothing recognised in it
  assert.deepEqual(picks.map((p) => p.t), [18, 10, 26]);        // 44 + 9 = 53 beats 45 + 2 = 47
  assert.equal(picks[0].key, 44 + HL.animalWeight * 0.9);
  assert.equal(picks[0].unsure, false);
});

test("if no frame shows an animal, frames are still offered but marked as a guess", () => {
  const picks = pickHighlights([f(2, 60, { animal: 0.05 }), f(12, 40, { animal: 0.02 })], 20);
  assert.deepEqual(picks.map((p) => p.t), [2, 12]);
  assert.ok(picks.every((p) => p.unsure));
  // a model file without the animal output: nothing is left out and nothing is marked
  const old = pickHighlights([f(2, 60), f(12, 40)], 20);
  assert.deepEqual(old.map((p) => [p.t, p.unsure, p.key]), [[2, false, 60], [12, false, 40]]);
});
