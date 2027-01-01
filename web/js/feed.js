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

// ---------- learned order (reports/simulation/bandit.md) ----------
// Inside a wait group, rank by how readily people support a pet once they see it, learned from
// the site's own log of views and completed payments. The starting guess comes from the photo
// score; an upper confidence bound gives pets with few views the benefit of the doubt, which
// replaces the daily shuffle as the way new pets get seen. A pet whose 30-day care goal is
// covered goes to the back of its group, so attention moves on to the next one.
// In the M4 simulation this raised fan money by about a third over the shuffled order, with
// money more concentrated on a few pets (top 1%: 41% against 32%). Assumptions are in the report.
export const LEARN = { priorViews: 200, z: 1, photoCoef: 0.15 };

/** Upper confidence bound on a support rate: mean + z sd of a Beta posterior. Same formula as src/sim_fundraising.py. */
export function supportRateIndex(views, supports, startRate, { priorViews, z } = LEARN) {
  const m = Math.min(startRate, 0.5);
  const a = m * priorViews + supports;
  const b = (1 - m) * priorViews + Math.max(0, views - supports);
  return a / (a + b) + z * Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));
}

/**
 * stats: Map of pet id -> { views, supports }. covered: Set of pet ids whose care goal is covered.
 * Order: wait group, then not-yet-covered first, then the learned index.
 */
export function feedOrderLearned(pets, stats, covered = new Set(), opts = LEARN) {
  const listed = pets.filter((p) => p.status !== "graduated");
  const stat = (p) => stats.get(p.id) || { views: 0, supports: 0 };
  const views = listed.reduce((s, p) => s + stat(p).views, 0);
  const supports = listed.reduce((s, p) => s + stat(p).supports, 0);
  const siteRate = (supports + 1) / (views + 100);
  const scored = listed.filter((p) => p.photoScore != null).map((p) => p.photoScore);
  const mean = scored.reduce((s, v) => s + v, 0) / (scored.length || 1);
  const sd = Math.sqrt(scored.reduce((s, v) => s + (v - mean) ** 2, 0) / (scored.length || 1)) || 1;
  const index = new Map(listed.map((p) => {
    const photoZ = p.photoScore == null ? 0 : (p.photoScore - mean) / sd;
    return [p.id, supportRateIndex(stat(p).views, stat(p).supports, siteRate * Math.exp(opts.photoCoef * photoZ), opts)];
  }));
  return listed.sort((a, b) =>
    BAND_RANK[b.wait.band] - BAND_RANK[a.wait.band] ||
    Number(covered.has(a.id)) - Number(covered.has(b.id)) ||
    index.get(b.id) - index.get(a.id) ||
    b.wait.expectedSpeed - a.wait.expectedSpeed ||
    String(a.id).localeCompare(String(b.id)));
}
