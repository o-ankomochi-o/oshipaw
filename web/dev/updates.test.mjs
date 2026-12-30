// Run: node --test web/dev/updates.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { UPDATE_LIMITS, backedPetIds, giftText, giftsFor, isForFan, unseenUpdates, unthanked, validateMediaFile, validateUpdate } from "../js/updates.js";

const pay = (o) => ({ kind: "payment", status: "paid", petId: "a", fanId: "me", amount: 5, at: 100, ...o });

test("an update needs text or media, and text has a length limit", () => {
  assert.ok(validateUpdate({ text: "  ", hasMedia: false }));
  assert.equal(validateUpdate({ text: "", hasMedia: true }), null);
  assert.equal(validateUpdate({ text: "x".repeat(UPDATE_LIMITS.text), hasMedia: false }), null);
  assert.ok(validateUpdate({ text: "x".repeat(UPDATE_LIMITS.text + 1), hasMedia: false }));
});

test("media: any image, short MP4/WebM video, nothing else", () => {
  assert.equal(validateMediaFile({ type: "image/png", size: 9e7 }), null);
  assert.equal(validateMediaFile({ type: "video/mp4", size: 1e6 }), null);
  assert.ok(validateMediaFile({ type: "video/mp4", size: UPDATE_LIMITS.videoBytes + 1 }));
  assert.ok(validateMediaFile({ type: "video/quicktime", size: 1 }));
  assert.ok(validateMediaFile({ type: "application/pdf", size: 1 }));
});

test("one thank-you covers every paid support since the previous thank-you", () => {
  const ledger = [
    pay({ at: 10, fanId: "f1", gift: "lick" }),
    pay({ at: 60, fanId: "f1", gift: "lick" }), pay({ at: 70, fanId: "f2", gift: "wand", amount: 5 }), pay({ at: 80, fanId: "f3", amount: 20 }),
    pay({ at: 75, fanId: "f4", status: "failed" }), { kind: "cheer", petId: "a", fanId: "f5", at: 76, amount: 0 },
    pay({ at: 77, fanId: "f6", petId: "b" }),
    pay({ at: 500, fanId: "f7" }),
  ];
  const updates = [{ petId: "a", kind: "thanks", at: 50 }, { petId: "a", kind: "news", at: 90 }, { petId: "b", kind: "thanks", at: 79 }];
  const owed = unthanked("a", ledger, updates, 100);
  assert.deepEqual(owed.fanIds.sort(), ["f1", "f2", "f3"]); // no failed payment, no cheer, no other pet, nothing from the future
  assert.equal(owed.payments, 3);
  assert.equal(owed.amount, 30);
  assert.deepEqual(owed.gifts, { lick: 1, wand: 1 });
  assert.equal(owed.since, 50);
  assert.equal(giftText(owed.gifts), "1 × lick treat, 1 × playtime with a wand toy");
  assert.equal(unthanked("a", ledger, [...updates, { petId: "a", kind: "thanks", at: 95 }], 100).payments, 0);
});

test("treat menu depends on the species and always has three choices", () => {
  assert.deepEqual(giftsFor(2).map((g) => g.id), ["lick", "wand", "dinner"]);
  assert.deepEqual(giftsFor(1).map((g) => g.id), ["chew", "fetch", "dinner"]);
});

test("news reaches fans who paid or pledge, including for a pet that has since been adopted", () => {
  const ledger = [pay({ petId: "a" }), pay({ petId: "x", status: "failed" }), { kind: "cheer", fanId: "me", petId: "c", at: 1 }, pay({ petId: "z", fanId: "other" })];
  const subs = [{ fanId: "me", petId: "n", movedFrom: "g", graduatedPetId: "g" }, { fanId: "other", petId: "q" }];
  const ids = backedPetIds(ledger, subs, "me");
  assert.deepEqual([...ids].sort(), ["a", "g", "n"]);
  const updates = [{ id: 1, petId: "a", at: 10 }, { id: 2, petId: "a", at: 30 }, { id: 3, petId: "g", at: 5 }, { id: 4, petId: "z", at: 99 }];
  assert.deepEqual(unseenUpdates(updates, { a: 20 }, ids).map((u) => u.id), [2, 3]);
});

test("a thank-you is marked as personal only for the fans it covers", () => {
  const u = { kind: "thanks", thanks: { fanIds: ["me"] } };
  assert.equal(isForFan(u, "me"), true);
  assert.equal(isForFan(u, "you"), false);
  assert.equal(isForFan({ kind: "news" }, "me"), false);
});
