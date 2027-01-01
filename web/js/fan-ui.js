// Fan-facing support UI: stats, simulated checkout, graduation hand-over, "My support" page.

import { dateText, h, petName, rm } from "./dom.js";
import { cardSummary, fanCard, fanCards } from "./fans.js";
import { WINDOW_DAYS, careDays, fanImpact, goalProgress, nextUncovered } from "./goals.js";
import { SPONSORS, petTotals, sponsorRemaining, validateAmount } from "./matching.js";
import { allPets, getPet } from "./store.js";
import * as S from "./support.js";
import { giftsFor } from "./updates.js";
import { newsSection } from "./updates-ui.js";
import { TOPUP, balance, cardFee, feeSummary, topUpComparison, validateTopUp } from "./wallet.js";

const PRESETS = { monthly: [5, 10, 20], treat: [3, 5, 10] };

const stat = (value, label) => h("div", {}, h("dt", {}, label), h("dd", {}, value));

// ---------- the block under the introduction on a fan page ----------
export async function supportPanel(pet, refresh) {
  const name = petName(pet.fields);
  const [ledger, subs] = await Promise.all([S.ledger(), S.subs()]);
  const t = petTotals(pet.id, ledger);
  const stats = h("dl", { class: "stats" },
    stat(rm(t.raised + t.matched), "raised for care"),
    stat(rm(t.matched), "added by sponsors"),
    stat(t.fans, t.fans === 1 ? "paying fan" : "paying fans"),
    stat(t.cheers, t.cheers === 1 ? "cheer" : "cheers"));

  if (pet.status === "graduated") {
    const waiting = subs.filter((s) => s.fanId === S.ME && s.status === "awaiting-choice" && s.graduatedPetId === pet.id);
    return h("div", { class: "cta" }, stats, fanCardNode(pet, ledger),
      ...(await Promise.all(waiting.map((s) => transferPrompt(s, refresh)))),
      waiting.length ? null : h("p", {}, `Support for ${name} is closed. `, h("a", { href: "#/" }, "Meet the pets still waiting.")));
  }

  const mySub = subs.find((s) => s.petId === pet.id && s.fanId === S.ME && s.status === "active");
  const goal = await goalBlock(pet, ledger);
  const cheerMsg = h("span", { class: "muted", role: "status" });
  return h("div", { class: "cta" }, stats, fanCardNode(pet, ledger), goal,
    h("div", { class: "cta-buttons" },
      mySub
        ? h("p", { class: "banner" }, `You support ${name} with ${rm(mySub.amount)} every month. `, h("a", { href: "#/support" }, "Manage"))
        : h("button", { class: "btn", type: "button", onclick: () => openCheckout(pet, "monthly", refresh) }, `Become a monthly fan of ${name}`),
      h("button", { class: "btn btn-ghost", type: "button", onclick: () => openCheckout(pet, "treat", refresh) }, "Send a one-off treat")),
    h("p", { class: "cheer-row" },
      h("button", { class: "btn btn-ghost btn-small", type: "button", onclick: async (e) => {
        e.currentTarget.disabled = true; // a double click must not count twice
        const r = await S.cheer(pet.id);
        if (r.ok) refresh(); else cheerMsg.textContent = r.reason;
      } }, "Cheer (free)"), cheerMsg),
    h("p", { class: "muted" }, "Sponsors add money to paid support only. Cheers are free and never move sponsor money."));
}

// ---------- fan card: a number and a date, earned by completed payments only ----------
function fanCardNode(pet, ledger) {
  const card = fanCard(S.ME, pet.id, ledger);
  if (!card) return null;
  const name = petName(pet.fields);
  return h("p", { class: "fan-card" },
    h("span", { class: "fan-no" }, `Fan no. ${card.number}`),
    h("span", {}, h("strong", {}, `You are fan no. ${card.number} of ${name}`), pet.status === "graduated" ? ", who found a home" : "", `. Fan since ${dateText(card.since)}`,
      cardSummary(card) ? ` · ${cardSummary(card)}` : "", "."));
}

// ---------- care goal: 30 days of this pet's care, and who is next once it is covered ----------
export function goalMeter(g) {
  return h("div", { class: `meter meter-goal${g.covered ? " is-covered" : ""}`, role: "img", "aria-label": `${g.pct} percent of the care goal` }, h("span", { style: `width:${g.pct}%` }));
}

async function goalBlock(pet, ledger) {
  const name = petName(pet.fields);
  const at = await S.now();
  const g = goalProgress(pet, ledger, at);
  const next = g.covered ? nextUncovered(pet, await allPets(), ledger, at)[0] : null;
  return h("section", { class: "goal", "aria-label": "Care goal" },
    h("p", { class: "goal-head" }, h("strong", {}, `Care, last ${WINDOW_DAYS} days`), h("span", {}, `${rm(g.got)} of ${rm(g.goal)}`)),
    goalMeter(g),
    g.covered
      ? h("p", {}, `${name}'s care is covered for now. More support still goes to ${name}.`,
          next ? [" Not covered yet: ", h("a", { href: `#/pet/${encodeURIComponent(next.pet.id)}` }, petName(next.pet.fields)),
            ` (${next.pet.wait.band === "longest" ? "likely a long wait, " : ""}${rm(next.progress.got)} of ${rm(next.progress.goal)}).`] : "")
      : h("p", {}, `About ${g.days} of ${WINDOW_DAYS} days covered. `, h("strong", {}, `${rm(g.left)} to go.`)),
    h("p", { class: "muted goal-note" }, `${rm(g.goal)} for ${WINDOW_DAYS} days is an assumed care cost for this demo, not a figure from the rescuer.`));
}

// ---------- graduation: the fan decides where paused monthly support goes ----------
export async function transferPrompt(sub, refresh) {
  const from = await getPet(sub.graduatedPetId);
  const options = (await S.suggestionsFor(sub)).slice(0, 3);
  const fromName = from ? petName(from.fields) : "your pet";
  const err = h("p", { class: "error", role: "alert" });
  const act = (fn) => async () => { try { await fn(); refresh(); } catch (e) { err.textContent = e.message; } };
  const top = options[0];
  return h("div", { class: "prompt" },
    h("h3", {}, `${fromName} found a home. Where should your ${rm(sub.amount)} a month go next?`),
    h("p", { class: "muted" }, "Your monthly support is paused. Nothing is charged until you choose."),
    top
      ? h("div", { class: "prompt-pick" },
          h("p", {}, h("strong", {}, "Suggested: "), h("a", { href: `#/pet/${encodeURIComponent(top.pet.id)}` }, petName(top.pet.fields)), top.reasons.length ? ` (${top.reasons.join(", ")})` : ""),
          h("button", { class: "btn", type: "button", onclick: act(() => S.moveSub(sub.id, top.pet.id)) }, `Move my support to ${petName(top.pet.fields)}`))
      : h("p", {}, "There is no other pet waiting right now."),
    options.length > 1
      ? h("p", {}, "Or choose: ", options.slice(1).map((o, i) => [i ? ", " : "", h("button", { class: "linkish", type: "button", onclick: act(() => S.moveSub(sub.id, o.pet.id)) }, petName(o.pet.fields))]))
      : null,
    h("p", {}, h("button", { class: "linkish", type: "button", onclick: act(() => S.cancelSub(sub.id)) }, "Stop this monthly support")),
    err);
}

// ---------- simulated checkout ----------
export function openCheckout(pet, startMode, onDone) {
  const name = petName(pet.fields);
  let mode = startMode;
  const gifts = giftsFor(pet.fields.Type);
  let gift = null;
  let amount = 0;
  const setMode = (m) => { mode = m; gift = m === "treat" ? gifts[1] : null; amount = gift ? gift.amount : PRESETS[m][1]; };
  setMode(startMode);
  let changed = false;
  let source = null; // "balance" or "card"; chosen for the fan the first time the form is drawn
  const body = h("div", { class: "dialog-body" });
  const dialog = h("dialog", { class: "checkout", "aria-label": `Support ${name}` }, body);
  const openedOn = location.hash;
  // Redraw the pet's page only if the visitor is still on it.
  dialog.addEventListener("close", () => { dialog.remove(); if (changed && location.hash === openedOn) onDone(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  // Give the gift a size the fan can picture: days of care, and whether it closes the gap.
  let progress = null;
  const goalLine = (total) => {
    if (!progress) return null;
    const days = careDays(total, progress.goal);
    const text = `About ${days >= 1 ? Math.round(days) : "half a"} day${days >= 1.5 ? "s" : ""} of ${name}'s care.`;
    return h("p", { class: "muted" }, text, !progress.covered && total >= progress.left ? h("strong", {}, ` This covers the rest of ${name}'s ${WINDOW_DAYS} days.`) : "");
  };

  async function drawForm(message) {
    progress = goalProgress(pet, await S.ledger(), await S.now());
    const summary = h("div", { class: "summary", "aria-live": "polite" });
    const error = h("p", { class: "error", role: "alert" }, message || "");
    const custom = h("input", { type: "number", min: 2, max: 500, step: 1, inputmode: "decimal", "aria-label": "Other amount in RM", placeholder: "Other" });
    const decline = h("input", { type: "checkbox" });
    const payBtn = h("button", { class: "btn", type: "button" });
    const chips = h("div", { class: "chips" });
    const bal = await S.myBalance();
    if (source === null) source = bal >= amount ? "balance" : "card";
    const sources = h("div", { class: "chips", role: "group", "aria-label": "Pay from" });
    const feeNote = h("p", { class: "muted" });

    async function update() {
      chips.replaceChildren(...(mode === "treat"
        ? gifts.map((g) => h("button", { class: "chip", type: "button", "aria-pressed": String(gift === g), onclick: () => { gift = g; amount = g.amount; custom.value = ""; update(); } }, `${g.label} · ${rm(g.amount)}`))
        : PRESETS[mode].map((a) => h("button", { class: "chip", type: "button", "aria-pressed": String(a === amount && custom.value === ""), onclick: () => { amount = a; custom.value = ""; update(); } }, rm(a)))));
      const problem = validateAmount(amount);
      if (source === "balance" && bal < amount) source = "card";
      sources.replaceChildren(
        h("button", { class: "chip", type: "button", disabled: bal < amount, "aria-pressed": String(source === "balance"), onclick: () => { source = "balance"; update(); } }, `Balance · ${rm(bal)}`),
        h("button", { class: "chip", type: "button", "aria-pressed": String(source === "card"), onclick: () => { source = "card"; update(); } }, "Card"),
        h("button", { class: "linkish", type: "button", onclick: () => { dialog.close(); openTopUp(() => openCheckout(pet, mode, onDone)); } }, bal > 0 ? "Top up" : "Add a balance"));
      if (!problem) {
        const fee = cardFee(amount, mode === "monthly");
        feeNote.textContent = source === "balance"
          ? "No card fee on this gift: the fee was paid once, when you topped up."
          : `Card fee on this payment: about ${rm(fee)} (${Math.round((100 * fee) / amount)}% of it), kept by the payment company. Paying from a balance avoids a fee on every small gift.`;
      } else feeNote.textContent = "";
      payBtn.disabled = Boolean(problem);
      payBtn.textContent = problem ? "Pay (simulated)" : `Pay ${rm(amount)}${mode === "monthly" ? " a month" : ""}${source === "balance" ? " from balance" : ""} (simulated)`;
      if (problem) { summary.replaceChildren(h("p", { class: "muted" }, problem)); return; }
      const m = await S.previewMatch(pet, amount);
      summary.replaceChildren(...[
        h("p", {}, h("span", {}, mode === "monthly" ? "You give each month" : gift ? `You give once: ${gift.label.toLowerCase()}` : "You give once"), h("strong", {}, rm(amount))),
        h("p", {}, h("span", {}, m.amount > 0 ? m.sponsorName : "Sponsor match"), h("strong", {}, m.amount > 0 ? `+ ${rm(m.amount)}` : "none")),
        m.amount > 0 ? null : h("p", { class: "muted" }, m.reason),
        h("p", { class: "total" }, h("span", {}, `Goes to ${name}'s care`), h("strong", {}, rm(amount + m.amount))),
        goalLine(amount + m.amount),
      ].filter(Boolean));
    }
    custom.addEventListener("input", () => {
      if (custom.value === "") setMode(mode); else { gift = null; amount = Number(custom.value); }
      update();
    });
    const seg = (m, label) => h("button", { class: "chip", type: "button", "aria-pressed": String(mode === m), onclick: () => { setMode(m); drawForm(); } }, label);

    payBtn.addEventListener("click", async () => {
      payBtn.disabled = true;
      payBtn.textContent = "Processing (simulated)…";
      await new Promise((r) => setTimeout(r, 500));
      try {
        const res = await S.pay({ petId: pet.id, amount, mode, simulateDecline: decline.checked, gift: gift?.id ?? null, source });
        changed = true;
        await drawResult(res);
      } catch (e) { drawForm(e.message); }
    });

    body.replaceChildren(
      h("h2", {}, `Support ${name}`),
      h("div", { class: "chips", role: "group", "aria-label": "Kind of support" }, seg("monthly", "Every month"), seg("treat", "One-off treat")),
      h("div", { class: "amounts" }, chips, custom),
      mode === "treat" ? h("p", { class: "muted" }, "A treat names what your gift is for. Nothing is bought or shipped through this site: the rescuer decides how the money is best used, and can thank everyone who gave with one photo or video update.") : "",
      summary,
      h("div", { class: "pay-from" }, h("span", { class: "muted" }, "Pay from"), sources),
      feeNote,
      h("p", { class: "sim-note" }, "Simulated checkout. No real money moves and no card details are asked for."),
      h("label", { class: "check" }, decline, "Test option: make this payment fail"),
      error,
      h("div", { class: "dialog-actions" }, h("button", { class: "btn btn-ghost", type: "button", onclick: () => dialog.close() }, "Cancel"), payBtn));
    await update();
  }

  async function drawResult({ payment, match }) {
    const ok = payment.status === "paid";
    const card = ok ? fanCard(S.ME, pet.id, await S.ledger()) : null;
    body.replaceChildren(
      h("h2", {}, ok ? `Thank you. You are now a fan of ${name}.` : "The payment did not go through."),
      ok
        ? h("div", { class: "summary" },
            h("p", {}, h("span", {}, payment.mode === "monthly" ? "You gave (repeats monthly until you stop it)" : "You gave"), h("strong", {}, rm(payment.amount))),
            h("p", {}, h("span", {}, match.amount > 0 ? match.sponsorName : "Sponsor match"), h("strong", {}, match.amount > 0 ? `+ ${rm(match.amount)}` : "none")),
            match.amount > 0 ? null : h("p", { class: "muted" }, match.reason),
            h("p", { class: "total" }, h("span", {}, `Went to ${name}'s care`), h("strong", {}, rm(payment.amount + match.amount))))
        : h("p", {}, "Declined (simulated). You were not charged and no sponsor money was released."),
      ok && card ? h("p", { class: "fan-card" }, h("span", { class: "fan-no" }, `Fan no. ${card.number}`),
        h("span", {}, card.months + card.treats === 1 ? `You are fan no. ${card.number} of ${name}. The number stays yours.` : `Fan no. ${card.number} of ${name} since ${dateText(card.since)} · ${cardSummary(card)}.`)) : "",
      ok ? h("p", { class: "muted" }, `When the rescuer posts news about ${name}, it appears on this page and under My support.`) : "",
      h("p", { class: "sim-note" }, `Simulated payment reference ${payment.id}.`),
      h("div", { class: "dialog-actions" },
        ok ? h("a", { class: "btn btn-ghost", href: "#/support", onclick: () => dialog.close() }, "See my support") : h("button", { class: "btn btn-ghost", type: "button", onclick: () => drawForm() }, "Try again"),
        h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "Done")));
  }

  document.body.append(dialog);
  drawForm().then(() => dialog.showModal());
}

// ---------- prepaid balance: one card charge for many small gifts ----------
export function openTopUp(onDone) {
  let amount = TOPUP.presets[1];
  let changed = false;
  const body = h("div", { class: "dialog-body" });
  const dialog = h("dialog", { class: "checkout", "aria-label": "Top up your balance" }, body);
  dialog.addEventListener("close", () => { dialog.remove(); if (changed) onDone?.(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  function draw(message) {
    const chips = h("div", { class: "chips" });
    const custom = h("input", { type: "number", min: TOPUP.min, max: TOPUP.max, step: 1, inputmode: "decimal", "aria-label": "Other amount in RM", placeholder: "Other" });
    const note = h("div", { class: "summary", "aria-live": "polite" });
    const decline = h("input", { type: "checkbox" });
    const btn = h("button", { class: "btn", type: "button" });
    const update = () => {
      chips.replaceChildren(...TOPUP.presets.map((a) => h("button", { class: "chip", type: "button", "aria-pressed": String(a === amount && custom.value === ""), onclick: () => { amount = a; custom.value = ""; update(); } }, rm(a))));
      const problem = validateTopUp(amount);
      btn.disabled = Boolean(problem);
      btn.textContent = problem ? "Top up (simulated)" : `Top up ${rm(amount)} (simulated)`;
      if (problem) { note.replaceChildren(h("p", { class: "muted" }, problem)); return; }
      const c = topUpComparison(amount);
      note.replaceChildren(
        h("p", {}, h("span", {}, "Card fee on this one charge"), h("strong", {}, `about ${rm(c.once)} (${Math.round((100 * c.once) / amount)}%)`)),
        h("p", {}, h("span", {}, `The same money as ${c.treats} separate RM5 treats`), h("strong", {}, `about ${rm(c.separately)} (${Math.round((100 * c.separately) / (c.treats * 5))}%)`)),
        h("p", { class: "muted" }, "The fee is what a payment company keeps: a percentage plus a fixed amount per charge. Fewer charges leave more for the pets."));
    };
    custom.addEventListener("input", () => { amount = custom.value === "" ? TOPUP.presets[1] : Number(custom.value); update(); });
    btn.addEventListener("click", async () => {
      btn.disabled = true; btn.textContent = "Processing (simulated)…";
      await new Promise((r) => setTimeout(r, 500));
      try {
        const entry = await S.topUp(amount, decline.checked);
        if (entry.status !== "paid") { draw("Declined (simulated). You were not charged."); return; }
        changed = true;
        body.replaceChildren(
          h("h2", {}, `${rm(amount)} added to your balance.`),
          h("p", {}, `Your balance is now ${rm(await S.myBalance())}. Treats and monthly support can be paid from it.`),
          h("p", { class: "sim-note" }, `Simulated payment reference ${entry.id}.`),
          h("div", { class: "dialog-actions" }, h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "Done")));
      } catch (e) { draw(e.message); }
    });
    body.replaceChildren(
      h("h2", {}, "Top up your balance"),
      h("p", { class: "muted" }, "Pay once, then give small treats without a card fee each time."),
      h("div", { class: "amounts" }, chips, custom),
      note,
      h("p", { class: "sim-note" }, "Simulated. No real money moves and no card details are asked for. You can take unused balance back at any time. A real service would need the right licence to hold balances."),
      h("label", { class: "check" }, decline, "Test option: make this payment fail"),
      h("p", { class: "error", role: "alert" }, message || ""),
      h("div", { class: "dialog-actions" }, h("button", { class: "btn btn-ghost", type: "button", onclick: () => dialog.close() }, "Cancel"), btn));
    update();
  }
  document.body.append(dialog);
  draw();
  dialog.showModal();
}

// ---------- "My support" page ----------
export async function supportPageNodes(refresh) {
  const [ledger, subs, pets] = await Promise.all([S.ledger(), S.subs(), allPets()]);
  const byId = new Map(pets.map((p) => [p.id, p]));
  const link = (id) => (byId.has(id) ? h("a", { href: `#/pet/${encodeURIComponent(id)}` }, petName(byId.get(id).fields)) : "Removed profile");
  const mine = ledger.filter((e) => e.fanId === S.ME);
  const myPayments = mine.filter((e) => e.kind === "payment").sort((a, b) => b.at - a.at);
  const matchFor = (id) => mine.find((e) => e.kind === "match" && e.paymentId === id);
  const paid = myPayments.filter((e) => e.status === "paid");
  const given = paid.reduce((s, e) => s + e.amount, 0);
  const unlocked = mine.filter((e) => e.kind === "match").reduce((s, e) => s + e.amount, 0);
  const active = subs.filter((s) => s.fanId === S.ME && s.status === "active");
  const waiting = subs.filter((s) => s.fanId === S.ME && s.status === "awaiting-choice");
  const cards = fanCards(S.ME, ledger).filter((c) => byId.has(c.petId));
  const bal = balance(S.ME, ledger);
  const fees = feeSummary(S.ME, ledger);
  const short = active.filter((s) => s.source === "balance" && s.amount > bal);
  const clockMsg = h("p", { class: "muted", role: "status" });

  return [
    h("div", { class: "page-head" }, h("h1", {}, "My support"),
      h("p", {}, "Everything here is simulated and stored in this browser only.")),
    h("div", { class: "prose wide" },
      h("dl", { class: "stats" }, stat(rm(given), "you gave"), stat(rm(unlocked), "sponsors added because of you"), stat(new Set(paid.map((e) => e.petId)).size, "pets supported"),
        stat(`about ${fanImpact(S.ME, ledger, pets).days}`, "days of care, with sponsors")),
      h("section", { class: "wallet" }, h("h2", {}, "Balance"),
        h("p", { class: "wallet-row" }, h("strong", { class: "wallet-amount" }, rm(bal)),
          h("button", { class: "btn btn-small", type: "button", onclick: () => openTopUp(refresh) }, "Top up"),
          bal > 0 ? h("button", { class: "linkish", type: "button", onclick: async () => { if (confirm(`Return your unused ${rm(bal)}? (simulated)`)) { await S.returnBalance(); refresh(); } } }, "Return unused balance") : null),
        short.length ? h("p", { class: "banner banner-warn", role: "status" }, `Your balance does not cover next month's ${short.map((s) => rm(s.amount)).join(" and ")} of monthly support. Top up before then; nothing is charged to a card without you.`) : null,
        fees.given > 0 ? h("p", { class: "muted" }, `Card fees on your support so far: about ${rm(fees.actual)}. `,
          fees.separate > fees.actual ? `Paying each gift by card would have cost about ${rm(fees.separate)}.` : fees.separate === fees.actual ? "Each gift was paid by card on its own; a balance would cut this." : "")
          : h("p", { class: "muted" }, "Pay once and give small treats from the balance, so a card fee is not taken from each one.")),
      cards.length ? h("section", {}, h("h2", {}, "Your fan cards"),
        h("p", { class: "muted" }, "A fan number is given at your first completed payment for a pet and never changes, also after the pet is adopted."),
        h("ul", { class: "rows" }, cards.map((c) => h("li", { class: "fan-card" },
          h("span", { class: "fan-no" }, `Fan no. ${c.number}`),
          h("span", {}, link(c.petId), byId.get(c.petId)?.status === "graduated" ? " (found a home)" : "", ` · fan since ${dateText(c.since)}`, cardSummary(c) ? ` · ${cardSummary(c)}` : ""))))) : null,
      await newsSection(),
      waiting.length ? h("section", {}, h("h2", {}, "Needs your choice"), ...(await Promise.all(waiting.map((s) => transferPrompt(s, refresh))))) : null,
      h("section", {}, h("h2", {}, "Monthly support"),
        active.length
          ? h("ul", { class: "rows" }, active.map((s) => h("li", {},
              h("span", {}, link(s.petId), ` · ${rm(s.amount)} a month · since ${dateText(s.startedAt)}`, s.movedFrom ? [" · moved from ", link(s.movedFrom)] : null),
              h("button", { class: "linkish", type: "button", onclick: async () => { if (confirm("Stop this monthly support?")) { await S.cancelSub(s.id); refresh(); } } }, "Stop"))))
          : h("p", { class: "muted" }, "No monthly support yet. ", h("a", { href: "#/" }, "Find a pet to follow.")),
        h("p", {}, h("button", { class: "btn btn-ghost btn-small", type: "button", onclick: async () => {
          const billed = await S.simulateNextMonth();
          const add = billed.reduce((s, b) => s + b.match.amount, 0);
          await refresh();
          const taken = billed.filter((b) => b.payment.status === "paid").length;
          document.querySelector("[data-clock]")?.replaceChildren(`Moved the demo clock forward one month: ${taken} monthly payment${taken === 1 ? "" : "s"} taken${billed.length > taken ? `, ${billed.length - taken} not taken because the balance was too low` : ""}, sponsors added ${rm(add)}.`);
        } }, "Demo: simulate next month")),
        h("p", { class: "muted", role: "status", "data-clock": true }, "Moves the demo clock forward 30 days and takes each active monthly payment once."), clockMsg),
      h("section", {}, h("h2", {}, "History"),
        myPayments.length
          ? h("div", { class: "table-wrap" }, h("table", {},
              h("thead", {}, h("tr", {}, ["Date", "Pet", "Kind", "You gave", "Sponsor added", "Status"].map((x) => h("th", { scope: "col" }, x)))),
              h("tbody", {}, myPayments.map((e) => {
                const m = matchFor(e.id);
                return h("tr", {}, h("td", {}, dateText(e.at)), h("td", {}, link(e.petId)), h("td", {}, e.mode === "monthly" ? "Monthly" : "Treat"),
                  h("td", {}, rm(e.amount)), h("td", {}, m ? rm(m.amount) : "none"), h("td", {}, e.status === "paid" ? (e.source === "balance" ? "Paid from balance" : "Paid by card (simulated)") : e.failReason === "balance" ? "Not taken: balance too low" : "Declined (simulated)"));
              }))))
          : h("p", { class: "muted" }, "No payments yet.")),
      h("section", {}, h("h2", {}, "Sponsors"),
        h("ul", { class: "rows" }, SPONSORS.map((s) => {
          const left = sponsorRemaining(s, ledger);
          return h("li", { class: "sponsor" },
            h("div", {}, h("strong", {}, s.name), h("p", { class: "muted" }, `${s.pitch} Up to ${rm(s.perPaymentCap)} per payment and ${rm(s.perFanPetMonthlyCap)} per fan, per pet, per month; at most ${rm(s.perPetMonthlyCap)} per pet and ${rm(s.perFanMonthlyCap)} per fan in a month.`)),
            h("div", { class: "pool" }, h("div", { class: "meter", role: "img", "aria-label": `${rm(left)} of ${rm(s.pool)} left` }, h("span", { style: `width:${(100 * left) / s.pool}%` })),
              h("span", { class: "muted" }, `${rm(left)} of ${rm(s.pool)} budget left`)));
        })))),
  ];
}
