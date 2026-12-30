// Tiny DOM helper. Text is always inserted as text nodes, never parsed as HTML.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const rm = (x) => `RM${Number.isInteger(x) ? x : x.toFixed(2)}`;
export const petName = (f) => {
  const n = String(f?.Name ?? "").trim();
  return n === "" || n.toLowerCase().includes("no name") ? "No name yet" : n;
};
export const dateText = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
