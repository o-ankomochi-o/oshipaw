// Drawn stand-in for pets without a photo (all synthetic demo pets use these).

const COAT = { 1: "#2f2c2a", 2: "#8a5a3b", 3: "#d59a3a", 4: "#e6c56a", 5: "#efe0c2", 6: "#9aa0a6", 7: "#f6f3ec" };
const BACKDROPS = ["#f3d9c9", "#d9e6dc", "#f1e3bd", "#dbe3ef", "#ecd7e0", "#d7e8e6"];

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function avatarDataUrl(pet) {
  const f = pet.fields;
  const coat = COAT[f.Color1] || COAT[2];
  const second = COAT[f.Color2] || (f.Color1 === 7 ? "#e9e4da" : "#f6f3ec");
  const bg = BACKDROPS[hash(pet.id) % BACKDROPS.length];
  const dark = f.Color1 === 1;
  const line = dark ? "#f6f3ec" : "#2f2c2a";
  const ears = f.Type === 2
    ? `<path d="M92 118 L104 52 L152 96 Z" fill="${coat}"/><path d="M228 118 L216 52 L168 96 Z" fill="${coat}"/>
       <path d="M104 104 L109 72 L134 96 Z" fill="${second}" opacity=".7"/><path d="M216 104 L211 72 L186 96 Z" fill="${second}" opacity=".7"/>`
    : `<ellipse cx="88" cy="140" rx="30" ry="56" transform="rotate(18 88 140)" fill="${coat}"/>
       <ellipse cx="232" cy="140" rx="30" ry="56" transform="rotate(-18 232 140)" fill="${coat}"/>`;
  const muzzle = f.Type === 2
    ? `<ellipse cx="160" cy="186" rx="34" ry="24" fill="${second}"/>`
    : `<ellipse cx="160" cy="192" rx="42" ry="32" fill="${second}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
    <rect width="320" height="320" fill="${bg}"/>
    <ellipse cx="160" cy="330" rx="120" ry="90" fill="${coat}"/>
    ${ears}
    <ellipse cx="160" cy="160" rx="82" ry="76" fill="${coat}"/>
    ${muzzle}
    <circle cx="128" cy="150" r="9" fill="${line}"/><circle cx="192" cy="150" r="9" fill="${line}"/>
    <circle cx="131" cy="147" r="3" fill="${dark ? "#2f2c2a" : "#f6f3ec"}"/><circle cx="195" cy="147" r="3" fill="${dark ? "#2f2c2a" : "#f6f3ec"}"/>
    <path d="M150 176 Q160 170 170 176 Q160 190 150 176 Z" fill="#3a3432"/>
    <path d="M160 188 Q160 200 148 202 M160 188 Q160 200 172 202" stroke="#3a3432" stroke-width="3" fill="none" stroke-linecap="round"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function coverUrl(pet) {
  const p = pet.photos?.[pet.coverIndex];
  return p ? p.dataUrl : avatarDataUrl(pet);
}
