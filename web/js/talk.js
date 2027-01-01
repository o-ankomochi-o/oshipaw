// The rescuer's own account of a pet, and questions and comments from visitors. Pure rules:
// no DOM, no storage. Unit-tested with `node --test web/dev/talk.test.mjs`.
//
// Nothing here is generated. The sections are written by the rescuer and shown as written; the
// automatic introduction stays limited to the form fields. A section left empty is shown as
// "not written yet" with a way to ask, so a gap is visible instead of being filled in.

export const ABOUT_SECTIONS = [
  { key: "story", label: "How they came to us", limit: 800,
    hint: "Where and when, who brought them, what is known about the time before. If little is known, say so.",
    ask: (name) => `How did ${name} come to you?` },
  { key: "health", label: "Health and medical history", limit: 600,
    hint: "Illness, injury, treatment, medicine, what it costs. Include the hard parts: people trust a page that does not hide them.",
    ask: (name) => `What is known about ${name}'s health?` },
  { key: "character", label: "Character and habits", limit: 500,
    hint: "With people, with other animals, what frightens them, what they do all day.",
    ask: (name) => `What is ${name} like day to day?` },
  { key: "likes", label: "Favourite food and things", limit: 300,
    hint: "Food, toys, places to sleep.",
    ask: (name) => `What does ${name} like to eat and play with?` },
];

/** Trim, cut to the limit, and drop empty sections. Unknown keys are ignored. */
export function cleanAbout(raw) {
  const out = {};
  for (const s of ABOUT_SECTIONS) {
    const text = String(raw?.[s.key] ?? "").replace(/\r\n/g, "\n").trim().slice(0, s.limit);
    if (text) out[s.key] = text;
  }
  return out;
}

export const missingSections = (about) => ABOUT_SECTIONS.filter((s) => !about?.[s.key]);

export const TALK_LIMITS = { text: 300, answer: 500, perPetPerDay: 3 };
const dayKey = (t) => new Date(t).toISOString().slice(0, 10);

/** A visitor's question or comment. Returns a message for the person, or null if it can be posted. */
export function validatePost({ kind, text, fanId, petId, at }, posts) {
  if (kind !== "question" && kind !== "comment") return "Choose a question or a comment.";
  const t = String(text ?? "").trim();
  if (!t) return kind === "question" ? "Write your question." : "Write your comment.";
  if (t.length > TALK_LIMITS.text) return `Keep it under ${TALK_LIMITS.text} characters.`;
  const today = posts.filter((p) => p.petId === petId && p.fanId === fanId && dayKey(p.at) === dayKey(at));
  if (today.length >= TALK_LIMITS.perPetPerDay) return `You can post ${TALK_LIMITS.perPetPerDay} times a day on one pet's page. Please come back tomorrow.`;
  if (today.some((p) => p.text.trim().toLowerCase() === t.toLowerCase())) return "You already posted this today.";
  return null;
}

export function validateAnswer(text) {
  const t = String(text ?? "").trim();
  if (!t) return "Write an answer.";
  if (t.length > TALK_LIMITS.answer) return `Keep the answer under ${TALK_LIMITS.answer} characters.`;
  return null;
}

/**
 * Order for readers: answered questions first (they work as a list of known facts, newest
 * answer on top), then questions still waiting (oldest first, so none is buried), then comments.
 */
export function orderTalk(posts) {
  const q = posts.filter((p) => p.kind === "question");
  return {
    answered: q.filter((p) => p.answer).sort((a, b) => b.answer.at - a.answer.at),
    waiting: q.filter((p) => !p.answer).sort((a, b) => a.at - b.at),
    comments: posts.filter((p) => p.kind === "comment").sort((a, b) => b.at - a.at),
  };
}
