// How alike two profiles are, from the form fields only. Pure: no DOM, no storage.
// Unit-tested with `node --test web/dev/similar.test.mjs`; src/recommend_eval.py is the Python port.
//
// This is a defined distance, not a trained model: the competition data has no record of which
// fan chose which pet, so a preference model could not be trained or checked. What can be
// checked on real data is what a recommender built on it does (reports/recommend).

// Species counts three times: someone who backed a dog is first shown dogs.
export const WEIGHTS = { species: 3, age: 1, breed: 1, size: 1, fur: 1, colours: 1, gender: 1, group: 1 };
const AGE_SPAN = 3; // log1p(months): 3 apart (about a factor of 20) counts as completely different

const ordinal = (a, b, span) => (a > 0 && b > 0 ? 1 - Math.abs(a - b) / span : 0.5); // 0 means "not sure"
const colours = (f) => new Set([f.Color1, f.Color2, f.Color3].filter((c) => c > 0));

/** The eight parts, each from 0 (different) to 1 (same). */
export function parts(a, b) {
  const ca = colours(a), cb = colours(b);
  const both = [...ca].filter((c) => cb.has(c)).length;
  const either = new Set([...ca, ...cb]).size;
  return {
    species: a.Type === b.Type ? 1 : 0,
    age: 1 - Math.min(1, Math.abs(Math.log1p(a.Age) - Math.log1p(b.Age)) / AGE_SPAN),
    breed: a.Type === b.Type && a.Breed1 > 0 && a.Breed1 === b.Breed1 ? 1 : 0,
    size: ordinal(a.MaturitySize, b.MaturitySize, 3),
    fur: ordinal(a.FurLength, b.FurLength, 2),
    colours: either ? both / either : 0.5,
    gender: a.Gender === b.Gender ? 1 : 0,
    group: (a.Quantity > 1) === (b.Quantity > 1) ? 1 : 0,
  };
}

/** Weighted mean of the parts: 0 to 1. */
export function similarity(a, b) {
  const p = parts(a, b);
  let sum = 0, total = 0;
  for (const k in WEIGHTS) { sum += WEIGHTS[k] * p[k]; total += WEIGHTS[k]; }
  return sum / total;
}

/** Short reasons a person can read, for the strongest matches only. */
export function alikeReasons(a, b) {
  const p = parts(a, b);
  const out = [];
  if (p.breed === 1) out.push("same breed");
  if (p.age >= 0.85) out.push("about the same age");
  if (p.colours >= 0.5 && colours(a).size && colours(b).size) out.push("similar colours");
  if (p.size === 1) out.push("same size");
  return out.slice(0, 2);
}
