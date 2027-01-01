// Reads frames from a short clip in the browser and scores them with the photo model.
// Nothing leaves the device. The choosing rules are in web/js/highlights.js.

import { HL, activity, frameStats, motionBetween, pickHighlights } from "./highlights.js";
import { photoTensorData, scorePhotoFull } from "./models.js";

const wait = (target, event, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("The clip took too long to read.")), ms);
  target.addEventListener(event, () => { clearTimeout(timer); resolve(); }, { once: true });
  target.addEventListener("error", () => { clearTimeout(timer); reject(new Error("That video could not be read.")); }, { once: true });
});

function snapshot(video, maxSide = 960) {
  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(video.videoWidth * scale));
  c.height = Math.max(1, Math.round(video.videoHeight * scale));
  c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
  return c;
}

// The middle of the frame: the central share of the width (full height) or of the height (full width).
function middle(canvas, shareW, shareH) {
  const w = Math.max(1, Math.round(canvas.width * shareW)), h = Math.max(1, Math.round(canvas.height * shareH));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d").drawImage(canvas, Math.round((canvas.width - w) / 2), Math.round((canvas.height - h) / 2), w, h, 0, 0, w, h);
  return c;
}

/**
 * Is a dog or cat in view, and not just at the edge? The smallest of three readings: the whole
 * frame, its middle 60% across, and its middle 60% up and down. In our check
 * (reports/photo_appeal/animal_check.md) this left out every frame with two thirds of the animal
 * outside the picture and about two thirds of those with half of it outside, and kept 96% of real pet photos.
 */
async function animalInView(canvas, whole) {
  if (whole == null) return null; // older model file without the animal output
  let least = whole;
  for (const part of [middle(canvas, CENTRE_SHARE, 1), middle(canvas, 1, CENTRE_SHARE)]) {
    if (least < HL.minAnimal) break;
    least = Math.min(least, (await scorePhotoFull(photoTensorData(part))).animal);
  }
  return least;
}
const CENTRE_SHARE = 0.6;

/**
 * Returns { duration, picks: [{ t, score, key, blurred, dataUrl, tensor }], activity: { level, mean }, read }.
 * `onProgress(done, total)` is called as frames are scored. maxSeconds guards against long files.
 */
export async function analyseClip(file, { onProgress = () => {}, maxSeconds = 60 } = {}) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.preload = "auto";
  try {
    video.src = url;
    await wait(video, "loadedmetadata", 8000);
    // Clips recorded in a browser can report no length until the end has been looked for.
    if (!Number.isFinite(video.duration)) { video.currentTime = 1e7; await wait(video, "seeked", 8000); }
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0 || !video.videoWidth) throw new Error("That video could not be read.");
    if (duration > maxSeconds) throw new Error(`Use a clip of at most ${maxSeconds} seconds.`);

    const frames = [];
    const motions = [];
    let previous = null;
    for (let i = 0; i < HL.frames; i++) {
      const t = ((i + 0.5) / HL.frames) * duration;
      video.currentTime = t;
      await wait(video, "seeked", 8000);
      const shot = snapshot(video);
      const tensor = photoTensorData(video);
      const stats = frameStats(tensor);
      if (previous) motions.push(motionBetween(previous, tensor));
      previous = tensor;
      const scored = stats.sd >= HL.blankSd ? await scorePhotoFull(tensor) : { score: NaN, animal: null };
      frames.push({ t, score: scored.score, animal: await animalInView(shot, scored.animal), ...stats, tensor, dataUrl: shot.toDataURL("image/jpeg", 0.85) });
      onProgress(i + 1, HL.frames);
    }
    return { duration, picks: pickHighlights(frames, duration), activity: activity(motions), read: frames.length };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}
