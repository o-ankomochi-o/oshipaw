// In-browser inference for both models (onnxruntime-web, WASM, single thread).
// Nothing is sent to a server: photos and profile fields stay on the device.

const WEB_ROOT = new URL("../", import.meta.url);
const url = (p) => new URL(p, WEB_ROOT).href;

let ortPromise = null;
let waitPromise = null;
let photoPromise = null;
let metaPromise = null;

function loadOrt() {
  if (!ortPromise) {
    ortPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = url("vendor/ort/ort.wasm.min.js");
      s.onload = () => {
        const ort = globalThis.ort;
        ort.env.wasm.wasmPaths = url("vendor/ort/");
        ort.env.wasm.numThreads = 1; // no cross-origin isolation needed on static hosts
        resolve(ort);
      };
      s.onerror = () => reject(new Error("Could not load the inference runtime."));
      document.head.appendChild(s);
    });
  }
  return ortPromise;
}

export function getWaitMeta() {
  if (!metaPromise) {
    metaPromise = fetch(url("models/wait_time_meta.json")).then((r) => {
      if (!r.ok) throw new Error("Could not load model metadata.");
      return r.json();
    });
  }
  return metaPromise;
}

async function waitSession() {
  if (!waitPromise) {
    waitPromise = loadOrt().then((ort) =>
      ort.InferenceSession.create(url("models/wait_time.onnx"), { executionProviders: ["wasm"] }));
    waitPromise.catch(() => { waitPromise = null; });
  }
  return waitPromise;
}

async function photoSession() {
  if (!photoPromise) {
    photoPromise = loadOrt().then((ort) =>
      ort.InferenceSession.create(url("models/photo_appeal.onnx"), { executionProviders: ["wasm"] }));
    photoPromise.catch(() => { photoPromise = null; });
  }
  return photoPromise;
}

const NUM = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Mirrors base_numeric() + add_freq() in src/wait_time_m1.py. Checked by web/dev/parity.html.
export function encodeFeatures(f, meta) {
  const name = String(f.Name ?? "").trim();
  const b1 = NUM(f.Breed1), b2 = NUM(f.Breed2), st = NUM(f.State);
  const colors = [NUM(f.Color1), NUM(f.Color2), NUM(f.Color3)];
  const v = {
    Type: NUM(f.Type), Age: NUM(f.Age), Breed1: b1, Breed2: b2, Gender: NUM(f.Gender),
    Color1: colors[0], Color2: colors[1], Color3: colors[2],
    MaturitySize: NUM(f.MaturitySize), FurLength: NUM(f.FurLength),
    Vaccinated: NUM(f.Vaccinated), Dewormed: NUM(f.Dewormed), Sterilized: NUM(f.Sterilized),
    Health: NUM(f.Health), Quantity: NUM(f.Quantity), Fee: NUM(f.Fee),
    VideoAmt: NUM(f.VideoAmt), PhotoAmt: NUM(f.PhotoAmt),
    HasName: name !== "" && !name.toLowerCase().includes("no name") ? 1 : 0,
    MixedBreed: b2 !== 0 || b1 === 307 ? 1 : 0,
    DomesticHair: [264, 265, 266].includes(b1) ? 1 : 0,
    NColors: colors.filter((c) => c !== 0).length,
    State: st,
    Breed1Freq: meta.freq_maps.Breed1[String(b1)] ?? 0,
    Breed2Freq: meta.freq_maps.Breed2[String(b2)] ?? 0,
    StateFreq: meta.freq_maps.State[String(st)] ?? 0,
  };
  return Float32Array.from(meta.features.map((k) => {
    if (!(k in v)) throw new Error(`Unknown model feature: ${k}`);
    return v[k];
  }));
}

// Turn the 5 class probabilities into what the product uses: a ranking score and a display band.
export function summarizeWait(proba, meta) {
  const p = Array.from(proba);
  const expectedSpeed = p.reduce((s, v, k) => s + v * k, 0);
  const raw = Math.min(Math.max(p[4], 1e-6), 1 - 1e-6);
  const { a, b } = meta.calibration_p_long;
  const pLong = 1 / (1 + Math.exp(-(a * Math.log(raw / (1 - raw)) + b)));
  const t = meta.bands_expected_speed;
  const band = expectedSpeed >= t.longest_wait_from ? "longest" : expectedSpeed >= t.longer_wait_from ? "longer" : "shorter";
  return { proba: p, expectedSpeed, pLong, band };
}

export async function predictWaitBatch(records) {
  const [ort, session, meta] = await Promise.all([loadOrt(), waitSession(), getWaitMeta()]);
  const f = meta.features.length;
  const data = new Float32Array(records.length * f);
  records.forEach((r, i) => data.set(encodeFeatures(r, meta), i * f));
  const out = await session.run({ [meta.input_name]: new ort.Tensor("float32", data, [records.length, f]) }, ["probabilities"]);
  const proba = out.probabilities.data;
  return records.map((_, i) => summarizeWait(proba.slice(i * 5, i * 5 + 5), meta));
}

export async function predictWait(record) {
  return (await predictWaitBatch([record]))[0];
}

export const PHOTO_SIZE = 224;

// Whole photo squashed to 224x224 (no crop), RGB 0..1, channel-first: same as training.
export function photoTensorData(source) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  // Transparent areas (cut-out PNGs) become white, not black: the model was trained on opaque photos,
  // and src/build_web_assets.py scores the demo photos the same way.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  ctx.drawImage(source, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const { data } = ctx.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const n = PHOTO_SIZE * PHOTO_SIZE;
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    out[i] = data[i * 4] / 255;
    out[n + i] = data[i * 4 + 1] / 255;
    out[2 * n + i] = data[i * 4 + 2] / 255;
  }
  return out;
}

// Below this share of probability on the dog and cat classes, no dog or cat is recognised in the
// picture. Chosen from reports/photo_appeal/animal_check.md: drawn images, charts and screenshots
// stayed under 0.08, and 97% of 1,000 real pet photos were above it.
export const ANIMAL_MIN = 0.15;

/** score: appeal, 1-100. animal: probability mass on dog + cat classes (null if the model file is an older one). */
export async function scorePhotoFull(float32chw) {
  const [ort, session] = await Promise.all([loadOrt(), photoSession()]);
  const out = await session.run({ image: new ort.Tensor("float32", float32chw, [1, 3, PHOTO_SIZE, PHOTO_SIZE]) });
  const a = out.animal?.data;
  return { score: out.score.data[0], dog: a ? a[0] : null, cat: a ? a[1] : null, animal: a ? a[0] + a[1] : null };
}

export async function scorePhotoData(float32chw) {
  return (await scorePhotoFull(float32chw)).score;
}

export async function scorePhoto(source) {
  return scorePhotoData(photoTensorData(source));
}

export async function warmUp() {
  await Promise.all([waitSession(), photoSession(), getWaitMeta()]);
}
