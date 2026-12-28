/**
 * Prepares a Short in the browser before upload: H.264/AAC MP4, at most
 * 720x1280 and 30 fps, about 2 Mbps, with the index at the front of the file so
 * playback starts sooner, with the Red House watermark drawn into every frame.
 * The server can't do this (no FFmpeg), so a browser that can't encode video
 * can't post: a short never goes up without its watermark. Location and other
 * camera metadata is dropped.
 *
 * mediabunny is imported on first use, so only people posting a video load it.
 */
import logoUrl from "../assets/logo.webp";

export const MAX_SHORT_BYTES = 20 * 1024 * 1024; // same as UploadController::MAX_VIDEO_BYTES
export const MAX_SHORT_SECONDS = 60;

// Busy footage can overshoot its bitrate and pass 20MB, so a smaller size follows.
const SIZES = [
  { shortSide: 720, longSide: 1280, bitrate: 2_000_000 },
  { shortSide: 540, longSide: 960, bitrate: 1_000_000 },
];
const MAX_FPS = 30;
const AUDIO_BITRATE = 128_000;
// A video already below the target gets a little more than it had, not the full
// bitrate: that would only make the file bigger.
const bitrateFor = (source, size) => Math.min(size.bitrate, Math.max(source.bitrate * 1.3, 500_000));

/** An error whose message can be shown to the partner as is. */
export class VideoError extends Error {}

const STILL_TOO_LARGE = `This video is still over ${MAX_SHORT_BYTES / 1024 / 1024}MB after compressing. Please trim it shorter and try again.`;
const CANT_COMPRESS = "This phone or browser can't prepare the video. Please try again in the latest Chrome.";

/**
 * @param {File} file
 * @param {{ onProgress?: (fraction: number) => void, signal?: AbortSignal }} options
 * @returns {Promise<{ file: File, thumbnail: File|null, durationMs: number,
 *   width: number, height: number }>}
 * Rejects with VideoError, or with an AbortError when `signal` is aborted.
 */
export async function compressVideo(file, { onProgress, signal } = {}) {
  const mb = await import("mediabunny");
  signal?.throwIfAborted();

  const input = new mb.Input({
    source: new mb.BlobSource(file),
    formats: [mb.MP4, mb.QTFF, mb.WEBM],
  });
  try {
    const source = await inspect(input);
    signal?.throwIfAborted();

    const logo = await loadLogo();
    let result = null;
    for (const size of SIZES) {
      result = await convert(mb, input, source, { size, logo, onProgress, signal, name: file.name });
      if (!result || result.size <= MAX_SHORT_BYTES) break; // null: this browser can't encode
    }
    if (!result) throw new VideoError(CANT_COMPRESS);
    if (result.size > MAX_SHORT_BYTES) throw new VideoError(STILL_TOO_LARGE);

    return { ...(await describe(mb, result)), file: result };
  } finally {
    input.dispose();
  }
}

async function inspect(input) {
  let track = null;
  try {
    track = await input.getPrimaryVideoTrack();
  } catch {
    // Not a video, or a damaged one.
  }
  if (!track) throw new VideoError("This file isn't a video we can read. Please choose an MP4 or MOV video.");

  const seconds = await track.computeDuration();
  // Phones often record a few frames past the limit.
  if (seconds > MAX_SHORT_SECONDS + 0.5) {
    throw new VideoError(`Shorts can be up to ${MAX_SHORT_SECONDS} seconds. This video is ${Math.round(seconds)} seconds.`);
  }
  const { averagePacketRate: fps, averageBitrate: bitrate } = await track.computePacketStats();
  return {
    codec: await track.getCodec(),
    width: await track.getDisplayWidth(),
    height: await track.getDisplayHeight(),
    hasAudio: Boolean(await input.getPrimaryAudioTrack()),
    fps,
    bitrate,
  };
}

const scaleFor = ({ width, height }, size) =>
  Math.min(1, size.shortSide / Math.min(width, height), size.longSide / Math.max(width, height));

async function loadLogo() {
  try {
    const response = await fetch(logoUrl);
    return await createImageBitmap(await response.blob());
  } catch {
    throw new VideoError("Couldn't load the watermark. Check your connection and try again.");
  }
}

/** Returns a function that draws a frame plus the watermark and gives back the canvas. */
function watermarker(logo, width, height) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d", { alpha: false });

  // Drawn once with a white glow, so the red logo also shows on dark or red footage.
  const w = Math.round(Math.min(width, height) * 0.3);
  const h = Math.round((w * logo.height) / logo.width);
  const glow = Math.max(2, Math.round(w / 40));
  const mark = Object.assign(document.createElement("canvas"), { width: w + glow * 4, height: h + glow * 4 });
  const markCtx = mark.getContext("2d");
  markCtx.shadowColor = "#fff";
  markCtx.shadowBlur = glow;
  for (let i = 0; i < 3; i += 1) markCtx.drawImage(logo, glow * 2, glow * 2, w, h);

  // Top right. Tall videos: below the feed's tabs, and inside the part a profile tile shows.
  const x = width - mark.width - Math.round(width * 0.03);
  const y = Math.round(height * (height > width ? 0.15 : 0.04));
  return (frame) => {
    frame.draw(ctx, 0, 0, width, height);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(mark, x, y);
    ctx.globalAlpha = 1;
    return canvas;
  };
}

/** Re-encodes to `size`. Returns the MP4 as a File, or null when this browser can't produce it. */
async function convert(mb, input, source, { size, logo, onProgress, signal, name }) {
  const scale = scaleFor(source, size);
  const even = (n) => Math.max(2, Math.round((n * scale) / 2) * 2); // H.264 needs even sizes
  const width = even(source.width);
  const height = even(source.height);
  const target = new mb.BufferTarget();
  let conversion;
  const cancel = () => conversion?.cancel();

  try {
    conversion = await mb.Conversion.init({
      input,
      output: new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target }),
      tracks: "primary",
      tags: {},
      showWarnings: false,
      video: {
        codec: "avc",
        width,
        height,
        fit: "fill",
        frameRate: source.fps > MAX_FPS + 1 ? MAX_FPS : undefined,
        quality: new mb.Quality({ bitrate: bitrateFor(source, size) }),
        keyFrameInterval: 2,
        allowTransformationMetadata: false,
        forceTranscode: true,
        process: watermarker(logo, width, height),
      },
      // AAC, which phones record, is copied as is; anything else is converted.
      audio: { codec: "aac", quality: new mb.Quality({ bitrate: AUDIO_BITRATE }) },
    });

    const kept = conversion.utilizedTracks.map((t) => t.type);
    // Never publish a short that silently lost its picture or its sound.
    if (!conversion.isValid || !kept.includes("video") || (source.hasAudio && !kept.includes("audio"))) return null;

    signal?.throwIfAborted();
    signal?.addEventListener("abort", cancel, { once: true });
    conversion.onProgress = (fraction) => onProgress?.(fraction);
    await conversion.execute();
  } catch (error) {
    signal?.throwIfAborted();
    console.warn("Video conversion failed", error);
    return null;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }

  const base = name.replace(/\.[^.]*$/, "") || "short";
  return new File([target.buffer], `${base}.mp4`, { type: "video/mp4" });
}

/** Final size and length, plus a cover image from about one second in. */
async function describe(mb, file) {
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: [mb.MP4] });
  try {
    const track = await input.getPrimaryVideoTrack();
    const seconds = await track.computeDuration();
    return {
      durationMs: Math.round(seconds * 1000),
      width: await track.getDisplayWidth(),
      height: await track.getDisplayHeight(),
      thumbnail: await cover(mb, track, Math.min(1, seconds / 2)),
    };
  } finally {
    input.dispose();
  }
}

async function cover(mb, track, at) {
  try {
    const frame = await new mb.CanvasSink(track).getCanvas(at);
    const toBlob = (type) => new Promise((resolve) => frame.canvas.toBlob(resolve, type, 0.8));
    let blob = await toBlob("image/webp");
    // Safari ignores WebP and returns a large PNG instead.
    if (blob?.type !== "image/webp") blob = await toBlob("image/jpeg");
    return blob && new File([blob], blob.type === "image/webp" ? "cover.webp" : "cover.jpg", { type: blob.type });
  } catch {
    return null; // the form can ask for a cover image instead
  }
}
