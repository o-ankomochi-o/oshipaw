// First-person intro written from profile facts only.
// Deterministic templates: no language model, no invented history, personality or medical detail.
// Generated once at registration and stored with the profile.

const SIZE = { 1: "small", 2: "medium-sized", 3: "large", 4: "extra large" };
const FUR = { 1: "short", 2: "medium-length", 3: "long" };

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function ageText(months) {
  if (months < 1) return "under a month";
  if (months < 12) return `${months} month${months === 1 ? "" : "s"}`;
  const y = Math.floor(months / 12), m = months % 12;
  return m === 0 || y >= 3 ? `${y} year${y === 1 ? "" : "s"}` : `${y} year${y === 1 ? "" : "s"} ${m} month${m === 1 ? "" : "s"}`;
}

function ageAdjective(months) {
  if (months < 1) return null;
  if (months < 12) return `${months}-month-old`;
  return `${Math.floor(months / 12)}-year-old`;
}

const article = (phrase) => (/^(8|11|18)(\D|$)|^[aeiou]/i.test(phrase) ? "an" : "a");
const joinList = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function noun(f, breedName, plural) {
  const young = f.Age < 12;
  const base = f.Type === 1 ? (young ? "puppy" : "dog") : (young ? "kitten" : "cat");
  const many = base === "puppy" ? "puppies" : `${base}s`;
  const word = plural ? many : base;
  if (!breedName || breedName === "Other / not listed") return word;
  if (breedName === "Mixed Breed") return `mixed-breed ${word}`;
  if (/^Domestic/.test(breedName)) return `${breedName.toLowerCase()} ${word}`;
  return `${breedName} ${word}`;
}

export function generateBio(f, labels, id = "") {
  const pick = (options, salt) => options[hash(`${id}|${salt}`) % options.length];
  const group = f.Quantity > 1;
  const P = group
    ? { am: "We're", my: "Our", i: "we", me: "us", have: "We have", was: "we" }
    : { am: "I'm", my: "My", i: "I", me: "me", have: "I have", was: "I" };
  const name = String(f.Name ?? "").trim();
  const hasName = name !== "" && !name.toLowerCase().includes("no name");
  const breed = (labels.breeds[String(f.Type)] || []).find((b) => b.id === f.Breed1)?.name;
  const colorName = (id_) => labels.colors.find((c) => c.id === id_)?.name.toLowerCase();
  const colors = [f.Color1, f.Color2, f.Color3].map(colorName).filter(Boolean);
  const state = labels.states.find((s) => s.id === f.State)?.name;
  const out = [];

  if (hasName) out.push(pick([`Hi, ${group ? "we're" : "I'm"} ${name}.`, `Hello, ${name} here.`], "hi"));
  else out.push(group ? "Hi! We don't have names yet." : "Hi! I don't have a name yet.");

  const gender = f.Gender === 1 ? "male " : f.Gender === 2 ? "female " : "";
  const adj = ageAdjective(f.Age);
  const n = noun(f, breed, group);
  if (group) {
    out.push(`${P.am} ${f.Quantity} ${gender}${n}, ${adj ? ageText(f.Age) + " old" : "not yet a month old"}.`);
  } else {
    const lead = `${adj ? adj + " " : ""}${gender}${n}`;
    out.push(`${P.am} ${article(lead)} ${lead}${adj ? "" : ", not yet a month old"}.`);
  }

  const looks = [];
  if (SIZE[f.MaturitySize]) looks.push(SIZE[f.MaturitySize]);
  const furPart = FUR[f.FurLength] ? `${FUR[f.FurLength]} ${colors.length ? joinList(colors) + " " : ""}fur` : (colors.length ? `${joinList(colors)} fur` : "");
  if (looks.length && furPart) out.push(`${P.am} ${looks[0]}, with ${furPart}.`);
  else if (looks.length) out.push(`${P.am} ${looks[0]}.`);
  else if (furPart) out.push(`${P.have} ${furPart}.`);

  const care = [];
  if (f.Vaccinated === 1) care.push("vaccinated");
  if (f.Dewormed === 1) care.push("dewormed");
  if (f.Sterilized === 1) care.push(f.Gender === 1 ? "neutered" : f.Gender === 2 ? "spayed" : "spayed or neutered");
  if (care.length) out.push(`${P.am} ${joinList(care)}.`);

  if (f.Health === 2) out.push(`${P.my} rescuer has noted a minor injury.`);
  else if (f.Health === 3) out.push(`${P.my} rescuer has noted a serious injury.`);

  const where = state ? ` in ${state}` : "";
  const fee = f.Fee > 0 ? `${P.my} adoption fee is RM${f.Fee}.` : `There is no adoption fee for ${P.me}.`;
  out.push(`${P.am} waiting for a home${where}. ${fee}`);

  out.push(pick([
    `Until ${P.my.toLowerCase()} family finds ${P.me}, ${P.i} would love to have you as a fan.`,
    `Will you be ${P.my.toLowerCase()} fan while ${P.i} wait?`,
  ], "bye"));

  return out.join(" ");
}
