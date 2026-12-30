// Replays a payment stream through the real computeMatch and prints [amount, sponsorId] per event.
// Used by src/sim_abuse.py --parity to check that the Python port of the rules agrees with this code.
import { readFileSync } from "node:fs";
import { computeMatch } from "../js/matching.js";

const { sponsors, events } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const ledger = [];
const out = [];
for (const e of events) {
  const at = Date.parse(e.at);
  const payment = { kind: "payment", status: e.status, fanId: e.fanId, petId: e.petId, amount: e.amount, at };
  const m = computeMatch({ payment, pet: { status: "listed", wait: { band: e.band } }, ledger, sponsors });
  ledger.push(payment);
  if (m.amount > 0) ledger.push({ kind: "match", sponsorId: m.sponsorId, fanId: e.fanId, petId: e.petId, amount: m.amount, at });
  out.push([m.amount, m.sponsorId]);
}
console.log(JSON.stringify(out));
