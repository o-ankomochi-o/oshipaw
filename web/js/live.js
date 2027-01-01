// Joint live sessions: an announcement, questions sent in beforehand, and a recap afterwards.
// Pure rules: no DOM, no storage. Unit-tested with `node --test web/dev/live.test.mjs`.
//
// The stream itself happens on whatever channel the rescuer already uses; this site does not
// stream. One session covers several pets and answers many fans at once, so it costs a rescuer
// one hour a month instead of a conversation per fan. Money is not collected in the stream:
// support stays on the pets' pages, where sponsor matching and the fan numbers apply, and where
// a small gift is not outshone by a large one (docs/ENGAGEMENT_NOTES.md).

export const LIVE_LIMITS = { title: 80, note: 400, recap: 800, question: 200, questionsPerFan: 2, maxPets: 8, minutes: 60 };
const MINUTE = 60000;

/** Only plain https links, and not too long. Empty is allowed: the link can be added later. */
export function validateLink(url) {
  const u = String(url ?? "").trim();
  if (!u) return null;
  if (u.length > 300) return "The link is too long.";
  let parsed;
  try { parsed = new URL(u); } catch { return "Enter a full link that starts with https://"; }
  if (parsed.protocol !== "https:") return "Use a link that starts with https://";
  return null;
}

export function validateLive({ title, at, petIds, link, note }, now) {
  const t = String(title ?? "").trim();
  if (!t) return "Give the session a title.";
  if (t.length > LIVE_LIMITS.title) return `Keep the title under ${LIVE_LIMITS.title} characters.`;
  if (!Number.isFinite(at)) return "Choose a date and time.";
  if (at < now) return "Choose a time in the future.";
  if (!Array.isArray(petIds) || petIds.length === 0) return "Choose at least one pet.";
  if (petIds.length > LIVE_LIMITS.maxPets) return `Choose at most ${LIVE_LIMITS.maxPets} pets, so each gets some time.`;
  if (String(note ?? "").length > LIVE_LIMITS.note) return `Keep the note under ${LIVE_LIMITS.note} characters.`;
  return validateLink(link);
}

/** upcoming -> live (for an hour from the start) -> ended. A session the rescuer closed is ended at once. */
export function liveStatus(live, now) {
  if (live.recap || now >= live.at + LIVE_LIMITS.minutes * MINUTE) return "ended";
  return now >= live.at ? "live" : "upcoming";
}

/** "in 8 days", "tomorrow", "in 3 hours", "in 20 minutes" */
export function untilText(at, now) {
  const ms = at - now;
  if (ms <= 0) return "now";
  const days = Math.floor(ms / (24 * 60 * MINUTE));
  if (days >= 2) return `in ${days} days`;
  if (days === 1) return "tomorrow";
  const hours = Math.floor(ms / (60 * MINUTE));
  if (hours >= 1) return `in ${hours} ${hours === 1 ? "hour" : "hours"}`;
  const minutes = Math.max(1, Math.floor(ms / MINUTE));
  return `in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** A question for the session. `mine` = questions already sent for this session. */
export function validateLiveQuestion({ text, fanId, liveId }, questions) {
  const t = String(text ?? "").trim();
  if (!t) return "Write your question.";
  if (t.length > LIVE_LIMITS.question) return `Keep it under ${LIVE_LIMITS.question} characters.`;
  const mine = questions.filter((q) => q.liveId === liveId && q.fanId === fanId);
  if (mine.length >= LIVE_LIMITS.questionsPerFan) return `You can send ${LIVE_LIMITS.questionsPerFan} questions for one session. Add your vote to others you want answered.`;
  if (questions.some((q) => q.liveId === liveId && q.text.trim().toLowerCase() === t.toLowerCase())) return "Someone already asked this. Add your vote to it.";
  return null;
}

/** One vote per person per question; asking counts as the first vote. Returns the new list of voters. */
export function toggleVote(question, fanId) {
  const votes = new Set(question.votes || []);
  if (fanId === question.fanId) return [...votes]; // the asker's vote cannot be taken back or doubled
  if (votes.has(fanId)) votes.delete(fanId); else votes.add(fanId);
  return [...votes];
}

/** Most wanted first, then the older question: the list the host reads from in the session. */
export function orderQuestions(questions) {
  return [...questions].sort((a, b) => (b.votes?.length || 0) - (a.votes?.length || 0) || a.at - b.at);
}

/**
 * Paid support to the session's pets from its start until an hour after it, with the sponsor
 * money it unlocked. Shown in the recap so fans can see what the hour did.
 */
export function liveSupport(live, ledger) {
  const from = live.at, to = live.at + 2 * LIVE_LIMITS.minutes * MINUTE;
  const inWindow = ledger.filter((e) => live.petIds.includes(e.petId) && e.at >= from && e.at < to);
  const paid = inWindow.filter((e) => e.kind === "payment" && e.status === "paid");
  const sum = (rows) => Math.round(rows.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  return { fans: new Set(paid.map((e) => e.fanId)).size, given: sum(paid), matched: sum(inWindow.filter((e) => e.kind === "match")) };
}
