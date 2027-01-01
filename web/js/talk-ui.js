// Fan page: the rescuer's own account of the pet, and questions and comments.

import { dateText, h, petName } from "./dom.js";
import { fanCard } from "./fans.js";
import { allOf, deleteFrom, putIn, putPet } from "./store.js";
import { ME, ledger as loadLedger, now } from "./support.js";
import { ABOUT_SECTIONS, TALK_LIMITS, cleanAbout, orderTalk, validateAnswer, validatePost } from "./talk.js";

export const allTalk = () => allOf("talk");

// ---------- "About", in the rescuer's words ----------
export function aboutSection(pet, refresh, onAsk) {
  const name = petName(pet.fields);
  const about = pet.about || {};
  const form = h("form", { class: "about-form" },
    ABOUT_SECTIONS.map((s) => h("label", {}, s.label,
      h("textarea", { name: s.key, maxlength: s.limit, rows: 3 }, about[s.key] || ""),
      h("span", { class: "hint" }, `${s.hint} Up to ${s.limit} characters.`))),
    h("p", { class: "muted" }, "Shown exactly as written. It is not rewritten, and the models do not read it."),
    h("button", { class: "btn btn-small", type: "submit" }, "Save"));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(form);
    await putPet({ ...pet, about: cleanAbout(Object.fromEntries(ABOUT_SECTIONS.map((s) => [s.key, d.get(s.key)]))) });
    refresh();
  });

  return h("section", { class: "about" },
    h("h2", {}, `About ${name}, in the rescuer's words`),
    pet.source === "demo" ? h("p", { class: "muted goal-note" }, "Demo: this pet is invented, and so is this account. On a real page the rescuer writes it.") : null,
    ABOUT_SECTIONS.map((s) => h("div", { class: "about-part" },
      h("h3", {}, s.label),
      about[s.key]
        ? h("p", { class: "about-text" }, about[s.key])
        : h("p", { class: "muted" }, "Not written yet. ",
            h("button", { class: "linkish", type: "button", onclick: () => onAsk(s.ask(name)) }, "Ask the rescuer")))),
    h("details", { class: "made rescuer-only" }, h("summary", {}, "Write or edit this"),
      h("div", {}, form)));
}

// ---------- questions and comments ----------
export async function talkSection(pet, refresh) {
  const name = petName(pet.fields);
  const [all, ledger, at] = await Promise.all([allTalk(), loadLedger(), now()]);
  const posts = all.filter((p) => p.petId === pet.id);
  const { answered, waiting, comments } = orderTalk(posts);

  const who = (p) => {
    const card = fanCard(p.fanId, pet.id, ledger);
    return [card ? h("span", { class: "fan-no" }, `Fan no. ${card.number}`) : h("span", { class: "who" }, "Visitor"),
      p.fanId === ME ? h("span", { class: "who" }, "you") : null,
      h("span", { class: "muted" }, dateText(p.at)),
      p.synthetic ? h("span", { class: "chip-mini" }, "Demo") : null];
  };
  const remove = (p) => h("button", { class: `linkish${p.fanId === ME ? "" : " rescuer-only"}`, type: "button", onclick: async () => {
    if (confirm(p.fanId === ME ? "Remove your post?" : "Remove this post?")) { await deleteFrom("talk", p.id); refresh(); }
  } }, "Remove");

  const answerBox = (p) => {
    const ta = h("textarea", { maxlength: TALK_LIMITS.answer, rows: 3, "aria-label": "Answer" });
    const err = h("p", { class: "error", role: "alert" });
    return h("details", { class: "answer-form rescuer-only" }, h("summary", {}, "Answer this question"),
      ta, err,
      h("button", { class: "btn btn-small", type: "button", onclick: async () => {
        const problem = validateAnswer(ta.value);
        if (problem) { err.textContent = problem; return; }
        await putIn("talk", { ...p, answer: { text: ta.value.trim(), at: await now() } });
        refresh();
      } }, "Post answer"));
  };

  const item = (p) => h("article", { class: `talk talk-${p.kind}` },
    h("p", { class: "talk-meta" }, who(p)),
    h("p", { class: "talk-text" }, p.text),
    p.answer ? h("div", { class: "talk-answer" },
      h("p", { class: "talk-meta" }, h("span", { class: "who who-rescuer" }, "Rescuer"), h("span", { class: "muted" }, dateText(p.answer.at))),
      h("p", { class: "talk-text" }, p.answer.text)) : null,
    p.kind === "question" && !p.answer ? h("p", { class: "muted talk-wait" }, "Waiting for the rescuer's answer.") : null,
    h("div", { class: "talk-actions" }, p.kind === "question" && !p.answer ? answerBox(p) : null, remove(p)));

  // new post
  let kind = "question";
  const text = h("textarea", { maxlength: TALK_LIMITS.text, rows: 3, "aria-label": "Your question or comment" });
  const count = h("span", { class: "muted" }, `0 / ${TALK_LIMITS.text}`);
  text.addEventListener("input", () => { count.textContent = `${text.value.length} / ${TALK_LIMITS.text}`; });
  const err = h("p", { class: "error", role: "alert" });
  const kinds = h("div", { class: "chips", role: "group", "aria-label": "Kind of post" });
  const drawKinds = () => kinds.replaceChildren(...[["question", "Ask a question"], ["comment", "Leave a comment"]].map(([k, label]) =>
    h("button", { class: "chip", type: "button", "aria-pressed": String(kind === k), onclick: () => { kind = k; drawKinds(); } }, label)));
  drawKinds();
  const post = h("button", { class: "btn btn-small", type: "button", onclick: async (e) => {
    if (e.currentTarget.disabled) return;
    e.currentTarget.disabled = true; // a double click must not post twice
    const button = e.currentTarget;
    const draft = { id: `talk-${crypto.randomUUID().slice(0, 10)}`, petId: pet.id, fanId: ME, kind, text: text.value.trim(), at, answer: null };
    const problem = validatePost(draft, await allTalk());
    if (problem) { err.textContent = problem; button.disabled = false; return; }
    await putIn("talk", draft);
    refresh();
  } }, "Post");

  const node = h("section", { class: "talk-section" },
    h("h2", {}, "Questions and comments"),
    h("p", { class: "muted" }, `Answers come from the rescuer. An answered question stays here, so the next visitor can read it instead of asking again.`),
    answered.length ? h("div", {}, h("h3", {}, "Answered"), answered.map(item)) : null,
    waiting.length ? h("div", {}, h("h3", {}, `Waiting for an answer (${waiting.length})`), waiting.map(item)) : null,
    comments.length ? h("div", {}, h("h3", {}, "Comments"), comments.map(item)) : null,
    posts.length ? null : h("p", { class: "muted" }, `Nobody has asked about ${name} yet.`),
    h("div", { class: "talk-form" }, kinds, text,
      h("div", { class: "talk-form-row" }, post, count), err,
      h("p", { class: "muted goal-note" }, `Up to ${TALK_LIMITS.perPetPerDay} posts a day on one page. Posts are shown as written and the rescuer can remove them. In this demo they are stored in this browser only.`)));

  // Used by "Ask the rescuer" next to a section that was not written.
  const ask = (question) => {
    kind = "question"; drawKinds();
    text.value = question; text.dispatchEvent(new Event("input"));
    node.querySelector(".talk-form").scrollIntoView({ behavior: "smooth", block: "center" });
    text.focus({ preventScroll: true });
  };
  return { node, ask };
}
