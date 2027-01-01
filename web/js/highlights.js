// Picking the best moments of a short clip. Pure rules: no DOM, no video, no model call.
// Unit-tested with `node --test web/dev/highlights.test.mjs`. The browser side is web/js/clip.js.
//
// A rescuer films; the browser picks. Frames are taken at even steps through the clip, each is
// scored by the photo model that already picks cover photos, and the top few that are sharp and
// not too close together in time are offered as photos. Nothing is uploaded and no outside
// service is called. How much the picture changes from frame to frame gives one plain line about
// how active the animal was; that line measures movement, it does not read mood or health.

export const HL = {
  frames: 12,          // frames read from the clip
  pick: 3,             // moments offered
  minGapShare: 0.12,   // two picks are at least this share of the clip apart
  blankSd: 0.02,       // below this spread of brightness a frame is empty (same rule as photos)
  softShare: 0.6,      // a frame under this share of the clip's median sharpness counts as blurred
  softPenalty: 8,      // points taken off a blurred frame's score
  minAnimal: 0.15,     // below this no dog or cat is recognised in the frame (same value as ANIMAL_MIN in models.js)
  animalWeight: 10,    // points added for a frame where the animal is plainly in view (times the animal value, 0-1)
  still: 0.015, lively: 0.05, // mean change between frames, on a 0-1 brightness scale
};

const luma = (chw, i, n) => 0.299 * chw[i] + 0.587 * chw[n + i] + 0.114 * chw[2 * n + i];

/** Spread of brightness and sharpness (mean step between neighbouring pixels) of one frame tensor. */
export function frameStats(chw, size = Math.round(Math.sqrt(chw.length / 3))) {
  const n = size * size;
  let sum = 0, sq = 0, edge = 0, edges = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const v = luma(chw, i, n);
      sum += v; sq += v * v;
      if (x + 1 < size) { edge += Math.abs(v - luma(chw, i + 1, n)); edges++; }
      if (y + 1 < size) { edge += Math.abs(v - luma(chw, i + size, n)); edges++; }
    }
  }
  const mean = sum / n;
  return { sd: Math.sqrt(Math.max(0, sq / n - mean * mean)), sharp: edges ? edge / edges : 0 };
}

/** Mean change in brightness between two frames of the same size (0 = identical). */
export function motionBetween(a, b) {
  const n = a.length / 3;
  let d = 0, count = 0;
  for (let i = 0; i < n; i += 4) { d += Math.abs(luma(a, i, n) - luma(b, i, n)); count++; }
  return count ? d / count : 0;
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };

/**
 * frames: [{ t, score, sd, sharp, animal }]. Returns up to `pick` frames, best first, each with
 * `key` (the score, less the blur penalty, plus points for the animal being in view).
 * Empty frames are never picked. Frames where no dog or cat is recognised are left out, unless
 * that would leave nothing: then they are offered with `unsure: true` so the page can say so.
 * `animal` may be missing (an older model file); such frames are treated as recognised.
 */
export function pickHighlights(frames, duration, opts = HL) {
  const filled = frames.filter((f) => f.sd >= opts.blankSd && Number.isFinite(f.score));
  const seen = filled.filter((f) => f.animal == null || f.animal >= opts.minAnimal);
  const unsure = seen.length === 0 && filled.length > 0;
  const usable = unsure ? filled : seen;
  const mid = median(usable.map((f) => f.sharp));
  const ranked = usable
    .map((f) => ({ ...f, unsure, blurred: f.sharp < opts.softShare * mid,
      key: f.score - (f.sharp < opts.softShare * mid ? opts.softPenalty : 0) + opts.animalWeight * (f.animal ?? 0) }))
    .sort((a, b) => b.key - a.key || a.t - b.t);
  const picks = [];
  // First keep picks apart in time, so three near-identical frames are not offered; then fill up.
  for (const gap of [duration * opts.minGapShare, 0]) {
    for (const f of ranked) {
      if (picks.length >= opts.pick) break;
      if (picks.includes(f)) continue;
      if (picks.every((p) => Math.abs(p.t - f.t) >= gap)) picks.push(f);
    }
  }
  return picks.sort((a, b) => b.key - a.key || a.t - b.t);
}

/** How much moved, from the changes between consecutive frames. */
export function activity(motions, opts = HL) {
  if (!motions.length) return { level: "unknown", mean: 0 };
  const mean = motions.reduce((s, v) => s + v, 0) / motions.length;
  return { level: mean < opts.still ? "still" : mean < opts.lively ? "some" : "lively", mean };
}

/** One optional sentence the rescuer can add to an update. Offered, never added automatically. */
export function activityLine(level, name) {
  if (level === "still") return `${name} was resting for most of this clip.`;
  if (level === "some") return `${name} was up and moving for part of this clip.`;
  if (level === "lively") return `${name} was on the move for most of this clip.`;
  return "";
}

export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
