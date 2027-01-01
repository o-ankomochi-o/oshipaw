// Run: node --test web/dev/similar.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alikeReasons, parts, similarity } from "../js/similar.js";

const dog = { Type: 1, Age: 24, Breed1: 307, Gender: 1, Color1: 1, Color2: 2, Color3: 0, MaturitySize: 2, FurLength: 1, Quantity: 1 };

test("a profile is fully alike itself, and the measure is symmetric", () => {
  assert.equal(similarity(dog, dog), 1);
  const cat = { ...dog, Type: 2, Breed1: 266, Age: 3, Color1: 7, Color2: 0 };
  assert.equal(similarity(dog, cat), similarity(cat, dog));
  assert.ok(similarity(dog, cat) < 0.6);
});

test("the other species never outranks a fairly different pet of the same species", () => {
  const twinCat = { ...dog, Type: 2 };                                       // same everything except species
  const otherDog = { ...dog, Age: 120, Breed1: 20, Gender: 2, Color1: 7, Color2: 0, MaturitySize: 4, FurLength: 3 };
  assert.ok(similarity(dog, otherDog) < similarity(dog, { ...dog, Age: 30 }));
  assert.equal(parts(dog, twinCat).breed, 0);                                // breed ids only mean something inside a species
  assert.ok(similarity(dog, twinCat) <= 0.6);
});

test("unknown size or fur is neutral, and colours use overlap", () => {
  assert.equal(parts(dog, { ...dog, MaturitySize: 0 }).size, 0.5);
  assert.equal(parts(dog, { ...dog, FurLength: 0 }).fur, 0.5);
  assert.equal(parts(dog, { ...dog, Color1: 2, Color2: 1 }).colours, 1);     // order does not matter
  assert.equal(parts(dog, { ...dog, Color2: 0 }).colours, 0.5);              // one of two shared
  assert.equal(parts(dog, { ...dog, Color1: 5, Color2: 6 }).colours, 0);
});

test("reasons are short and only for strong matches", () => {
  assert.deepEqual(alikeReasons(dog, dog), ["same breed", "about the same age"]);
  assert.deepEqual(alikeReasons(dog, { ...dog, Breed1: 1, Age: 200, Color1: 7, Color2: 0, MaturitySize: 4 }), []);
});

test("matches the Python port on every pair of the synthetic demo pets", () => {
  const { cases } = JSON.parse(readFileSync(new URL("./similar_cases.json", import.meta.url), "utf8"));
  assert.ok(cases.length >= 60);
  for (const c of cases) assert.ok(Math.abs(similarity(c.a, c.b) - c.similarity) < 1e-12, JSON.stringify(c));
});
