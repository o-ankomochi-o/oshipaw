// Feed order. Pure: unit-tested with `node --test web/dev/feed.test.mjs`.

const BAND_RANK = { longest: 2, longer: 1, shorter: 0 };

// How strongly the order inside a wait band is reshuffled each day, in standard deviations of
// the photo scores on show. 0 = fixed photo order, large = random. The M4 simulation
// (reports/simulation) found a fixed order sends most support to a handful of pets; 2 is a
// middle setting that keeps part of the photo-order gain.
export const FEED_SHUFFLE = 2;

function hash32(str) {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) x = Math.imul(x ^ str.charCodeAt(i), 16777619);
  x ^= x >>> 15; x = Math.imul(x, 2246822507); x ^= x >>> 13; x = Math.imul(x, 3266489909);
  return (x ^ (x >>> 16)) >>> 0;
}

// Standard normal that depends only on the pet and the day: the same for every visitor all day.
function dailyNoise(id, day) {
  const u1 = (hash32(`${id}|${day}|a`) + 1) / 4294967297;
  const u2 = hash32(`${id}|${day}|b`) / 4294967296;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Likely long-stayers first. Inside a band: cover-photo score plus a daily shuffle,
 * so the same few pets do not hold the top slots for months.
 */
export function feedOrder(pets, day = new Date().toISOString().slice(0, 10), shuffle = FEED_SHUFFLE) {
  const listed = pets.filter((p) => p.status !== "graduated");
  const scores = listed.map((p) => p.photoScore ?? 0);
  const mean = scores.reduce((s, v) => s + v, 0) / (scores.length || 1);
  const sd = Math.sqrt(scores.reduce((s, v) => s + (v - mean) ** 2, 0) / (scores.length || 1)) || 1;
  const key = new Map(listed.map((p) => [p.id, (p.photoScore ?? 0) / sd + shuffle * dailyNoise(p.id, day)]));
  return listed.sort((a, b) =>
    BAND_RANK[b.wait.band] - BAND_RANK[a.wait.band] ||
    key.get(b.id) - key.get(a.id) ||
    b.wait.expectedSpeed - a.wait.expectedSpeed);
}
