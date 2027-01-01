// Joint live sessions: list, one session's page, and the notices shown elsewhere.
// The site does not stream. It carries the announcement, the questions and the recap.

import { coverUrl } from "./avatar.js";
import { h, petName, rm } from "./dom.js";
import { LIVE_LIMITS, liveStatus, liveSupport, orderQuestions, toggleVote, untilText, validateLink, validateLive, validateLiveQuestion } from "./live.js";
import { allOf, allPets, deleteFrom, getMeta, putIn, setMeta } from "./store.js";
import { ME, ledger as loadLedger, now } from "./support.js";

export const allLives = async () => (await getMeta("lives")) || [];
const saveLives = (lives) => setMeta("lives", lives);
const liveQuestions = async (liveId) => (await allOf("talk")).filter((p) => p.kind === "live" && p.liveId === liveId);

const whenText = (t) => new Date(t).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const toInput = (t) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
const STATUS = { upcoming: "Coming up", live: "Live now", ended: "Ended" };

/** The next session that has not ended, or null. Optionally only one that includes a given pet. */
export async function nextLive(petId = null) {
  const at = await now();
  return (await allLives())
    .filter((l) => liveStatus(l, at) !== "ended" && (!petId || l.petIds.includes(petId)))
    .sort((a, b) => a.at - b.at)[0] || null;
}

/** One line for the feed and for a pet's page. */
export async function liveNotice(petId = null) {
  const live = await nextLive(petId);
  if (!live) return null;
  const at = await now();
  const status = liveStatus(live, at);
  return h("p", { class: "live-notice" },
    h("span", { class: `pill-live ${status}` }, status === "live" ? "Live now" : "Joint live"),
    h("span", {}, h("strong", {}, live.title), ` · ${whenText(live.at)} (${status === "live" ? "on now" : untilText(live.at, at)}) · ${live.petIds.length} ${live.petIds.length === 1 ? "pet" : "pets"}`),
    h("a", { href: `#/live/${encodeURIComponent(live.id)}` }, status === "live" ? "See the session" : "Send a question"));
}

// ---------- rescuer: plan or edit a session ----------
function liveForm(live, pets, onSave) {
  const waiting = pets.filter((p) => p.status !== "graduated" || live?.petIds.includes(p.id));
  const err = h("p", { class: "error", role: "alert" });
  const form = h("form", { class: "about-form" },
    h("label", {}, "Title", h("input", { type: "text", name: "title", maxlength: LIVE_LIMITS.title, value: live?.title || "" })),
    h("label", {}, "Date and time", h("input", { type: "datetime-local", name: "at", value: live ? toInput(live.at) : "" })),
    h("label", {}, "Link to the stream (optional)", h("input", { type: "url", name: "link", maxlength: 300, placeholder: "https://", value: live?.link || "" }),
      h("span", { class: "hint" }, "Where you will stream, on a channel you already use. It can be added later. This site does not stream.")),
    h("label", {}, "A note for fans (optional)", h("textarea", { name: "note", maxlength: LIVE_LIMITS.note, rows: 2 }, live?.note || "")),
    h("fieldset", { class: "pick-pets" }, h("legend", {}, `Pets in this session (up to ${LIVE_LIMITS.maxPets})`),
      waiting.map((p) => h("label", { class: "check" }, h("input", { type: "checkbox", name: "pet", value: p.id, checked: Boolean(live?.petIds.includes(p.id)) }), petName(p.fields)))),
    err,
    h("button", { class: "btn btn-small", type: "submit" }, live ? "Save changes" : "Announce the session"));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(form);
    const draft = {
      ...(live || { id: `live-${crypto.randomUUID().slice(0, 8)}`, recap: null }),
      title: String(d.get("title") || "").trim(), at: new Date(String(d.get("at"))).getTime(),
      link: String(d.get("link") || "").trim(), note: String(d.get("note") || "").trim(), petIds: d.getAll("pet").map(String),
    };
    const problem = validateLive(draft, await now());
    if (problem) { err.textContent = problem; return; }
    const lives = (await allLives()).filter((l) => l.id !== draft.id);
    await saveLives([...lives, draft]);
    onSave(draft);
  });
  return form;
}

// ---------- list of sessions ----------
export async function liveListNodes(refresh) {
  const [lives, pets, at] = await Promise.all([allLives(), allPets(), now()]);
  const byId = new Map(pets.map((p) => [p.id, p]));
  const row = (l) => {
    const status = liveStatus(l, at);
    return h("li", {}, h("a", { class: "live-row", href: `#/live/${encodeURIComponent(l.id)}` },
      h("span", { class: `pill-live ${status}` }, STATUS[status]),
      h("span", {}, h("strong", {}, l.title), h("span", { class: "muted" }, ` ${whenText(l.at)}${status === "upcoming" ? ` (${untilText(l.at, at)})` : ""} · ${l.petIds.map((id) => byId.has(id) ? petName(byId.get(id).fields) : null).filter(Boolean).join(", ")}`))));
  };
  const open = lives.filter((l) => liveStatus(l, at) !== "ended").sort((a, b) => a.at - b.at);
  const past = lives.filter((l) => liveStatus(l, at) === "ended").sort((a, b) => b.at - a.at);
  return [
    h("div", { class: "page-head" }, h("h1", {}, "Joint live sessions"),
      h("p", {}, "About once a month a rescuer shows several pets in one live session, on a channel they already use, and answers the questions fans sent in. One hour reaches every fan at once.")),
    h("div", { class: "prose wide" },
      h("section", {}, h("h2", {}, "Coming up"), open.length ? h("ul", { class: "rows live-rows" }, open.map(row)) : h("p", { class: "muted" }, "No session is planned right now.")),
      past.length ? h("section", {}, h("h2", {}, "Earlier sessions"), h("ul", { class: "rows live-rows" }, past.map(row))) : null,
      h("details", { class: "made rescuer-only" }, h("summary", {}, "Plan a session"),
        h("div", {}, liveForm(null, pets, (l) => { location.hash = `#/live/${encodeURIComponent(l.id)}`; }))),
      ),
  ];
}

// ---------- one session ----------
export async function livePageNodes(id, refresh) {
  const [lives, pets, at, ledger] = await Promise.all([allLives(), allPets(), now(), loadLedger()]);
  const live = lives.find((l) => l.id === id);
  if (!live) return [h("div", { class: "empty" }, h("h1", {}, "This session is not here."), h("p", {}, h("a", { href: "#/live" }, "All live sessions")))];
  const status = liveStatus(live, at);
  const inLive = live.petIds.map((pid) => pets.find((p) => p.id === pid)).filter(Boolean);
  const questions = orderQuestions(await liveQuestions(live.id));

  // questions
  const err = h("p", { class: "error", role: "alert" });
  const text = h("textarea", { maxlength: LIVE_LIMITS.question, rows: 2, "aria-label": "Your question for the session" });
  const send = h("button", { class: "btn btn-small", type: "button", onclick: async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    const draft = { id: `liveq-${crypto.randomUUID().slice(0, 10)}`, kind: "live", liveId: live.id, petId: null, fanId: ME, text: text.value.trim(), at, votes: [ME] };
    const problem = validateLiveQuestion(draft, await liveQuestions(live.id));
    if (problem) { err.textContent = problem; button.disabled = false; return; }
    await putIn("talk", draft);
    refresh();
  } }, "Send question");
  const qItem = (q) => {
    const votes = q.votes || [];
    const mine = votes.includes(ME);
    return h("li", { class: "live-q" },
      h("button", { class: "chip vote", type: "button", "aria-pressed": String(mine), disabled: status === "ended" || q.fanId === ME,
        title: q.fanId === ME ? "Your own question" : mine ? "Take back your vote" : "I want this answered too",
        onclick: async (e) => { e.currentTarget.disabled = true; await putIn("talk", { ...q, votes: toggleVote(q, ME) }); refresh(); } },
        `${votes.length} ${votes.length === 1 ? "vote" : "votes"}`),
      h("span", { class: "live-q-text" }, q.text, q.fanId === ME ? h("span", { class: "who" }, "you") : null, q.synthetic ? h("span", { class: "chip-mini" }, "Demo") : null),
      h("button", { class: `linkish${q.fanId === ME ? "" : " rescuer-only"}`, type: "button", onclick: async () => { if (confirm("Remove this question?")) { await deleteFrom("talk", q.id); refresh(); } } }, "Remove"));
  };

  // recap, written by the rescuer when the session is over
  const recapErr = h("p", { class: "error", role: "alert" });
  const recapText = h("textarea", { maxlength: LIVE_LIMITS.recap, rows: 4, "aria-label": "Recap" }, live.recap?.text || "");
  const recLink = h("input", { type: "url", maxlength: 300, placeholder: "https://", "aria-label": "Link to the recording", value: live.recap?.link || "" });
  const saveRecap = h("button", { class: "btn btn-small", type: "button", onclick: async () => {
    const t = recapText.value.trim();
    const problem = !t ? "Write a few lines about what happened." : validateLink(recLink.value);
    if (problem) { recapErr.textContent = problem; return; }
    await saveLives(lives.map((l) => (l.id === live.id ? { ...l, recap: { text: t, link: recLink.value.trim(), at } } : l)));
    refresh();
  } }, live.recap ? "Save the recap" : "End the session and post the recap");
  const sup = liveSupport(live, ledger);

  return [
    h("a", { class: "back", href: "#/live" }, "← All live sessions"),
    h("article", { class: "prose wide live-page" },
      h("p", {}, h("span", { class: `pill-live ${status}` }, STATUS[status]), live.synthetic ? h("span", { class: "chip-mini" }, "Demo: an invented session") : null),
      h("h1", {}, live.title),
      h("p", { class: "live-when" }, whenText(live.at), status === "upcoming" ? ` · ${untilText(live.at, at)}` : "", h("span", { class: "muted" }, " (your local time, about an hour)")),
      live.note ? h("p", { class: "about-text" }, live.note) : null,
      status === "ended" ? null : live.link
        ? h("p", {}, h("a", { class: "btn", href: live.link, target: "_blank", rel: "noopener noreferrer" }, "Open the stream (another site)"))
        : h("p", { class: "muted" }, "The host has not added the link to the stream yet. It will appear here."),

      live.recap ? h("section", { class: "live-recap" }, h("h2", {}, "What happened"),
        h("p", { class: "about-text" }, live.recap.text),
        live.recap.link ? h("p", {}, h("a", { href: live.recap.link, target: "_blank", rel: "noopener noreferrer" }, "Watch the recording (another site)")) : null,
        sup.given > 0 ? h("p", { class: "banner" }, `During the session and the hour after it, ${sup.fans} ${sup.fans === 1 ? "fan" : "fans"} gave ${rm(sup.given)} to these pets, and sponsors added ${rm(sup.matched)}.`) : null) : null,

      h("section", {}, h("h2", {}, "Pets in this session"),
        h("ul", { class: "alike-list" }, inLive.map((p) => h("li", {}, h("a", { href: `#/pet/${encodeURIComponent(p.id)}` },
          h("img", { src: coverUrl(p), alt: "", loading: "lazy" }),
          h("span", {}, h("strong", {}, petName(p.fields)), h("span", { class: "muted" }, p.status === "graduated" ? "found a home" : "open the page to support")))))),
        h("p", { class: "muted" }, "Support is given on each pet's page, not in the stream. That way sponsors can add to it, it counts towards the pet's care goal, and a small gift is not pushed aside by a large one.")),

      h("section", {}, h("h2", {}, status === "ended" ? "Questions that were sent" : "Questions for the session"),
        status === "ended" ? null : h("p", { class: "muted" }, "Send a question, or vote for one you also want answered. The host reads from the top of the list, so one answer serves everyone who asked."),
        questions.length ? h("ul", { class: "live-qs" }, questions.map(qItem)) : h("p", { class: "muted" }, "No questions yet."),
        status === "ended" ? h("p", { class: "muted" }, "Questions are closed.") : h("div", { class: "talk-form" }, text, h("div", { class: "talk-form-row" }, send), err,
          h("p", { class: "muted goal-note" }, `Up to ${LIVE_LIMITS.question} characters and ${LIVE_LIMITS.questionsPerFan} questions a person for one session.`))),

      h("details", { class: "made rescuer-only" }, h("summary", {}, live.recap ? "Edit the recap" : "After the session: write the recap"),
        h("div", { class: "about-form" }, h("p", { class: "muted" }, "A few lines for the fans who could not watch: what the pets did, which questions were answered."),
          recapText, h("label", {}, "Link to the recording (optional)", recLink), recapErr, saveRecap)),
      status === "ended" ? null : h("details", { class: "made rescuer-only" }, h("summary", {}, "Edit this session"),
        h("div", {}, liveForm(live, pets, refresh))),
      h("p", { class: "rescuer-only" }, h("button", { class: "btn btn-danger btn-small", type: "button", onclick: async () => {
        if (!confirm("Remove this session and its questions?")) return;
        for (const q of await liveQuestions(live.id)) await deleteFrom("talk", q.id);
        await saveLives(lives.filter((l) => l.id !== live.id));
        location.hash = "#/live";
      } }, "Remove this session"))),
  ];
}
