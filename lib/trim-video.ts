/**
 * Browser-side trimming for the composer: cut a clip to the part she chose
 * and, when that part is still too big to upload, make it smaller. It all
 * happens on her own device (WebCodecs, through Mediabunny); the server
 * never transcodes.
 *
 * The picture is copied untouched whenever it can be. It is only encoded
 * again when the cut falls between two key frames or the part is too big.
 */
import type { ConversionOptions, Input, InputVideoTrack } from "mediabunny";
import { VIDEO_LIMIT_MB } from "@/lib/video-poster";

const LIMIT = VIDEO_LIMIT_MB * 1024 * 1024;
/** aim below the limit: encoders don't hit a bitrate exactly */
const TARGET = LIMIT * 0.9;
const AUDIO_BITS = 192_000;
/** the longest part of a big video that still looks good when it has to fit the limit */
export const MAX_TRIM_SECONDS = 180;
/** how far a cut may drift, in seconds, to keep the picture untouched */
const DRIFT = 0.1;

export type Range = { start: number; end: number };

/** Something she can act on; the message is shown as it is. */
export class TrimError extends Error {}

/** The longest part she can pick from this file, in this browser. */
export async function longestTrim(file: File, duration: number): Promise<number> {
  if (file.size <= LIMIT) return duration;
  const { canEncodeVideo } = await import("mediabunny");
  if (await canEncodeVideo("avc", { width: 1280, height: 720 })) return Math.min(duration, MAX_TRIM_SECONDS);
  // can't make it smaller here: only what fits as it is
  return Math.min(duration, MAX_TRIM_SECONDS, (duration * TARGET) / file.size);
}

/** How long a video is, read from the file: iPhones can hold back a <video> until it's played. */
export async function clipLength(file: File): Promise<number> {
  const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    return await input.computeDuration();
  } finally {
    input.dispose();
  }
}

/** Paint frames from the whole video side by side. False when this browser can't read them from the file. */
export async function paintStrip(file: File, canvas: HTMLCanvasElement, count: number, duration: number, gone: () => boolean): Promise<boolean> {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import("mediabunny");
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    const track = await input.getPrimaryVideoTrack();
    const ctx = canvas.getContext("2d");
    if (!track || !ctx || !(await track.canDecode())) return false;
    const width = canvas.width / count;
    const sink = new CanvasSink(track, { width, height: canvas.height, fit: "cover", poolSize: 1 });
    let i = 0;
    for await (const frame of sink.canvasesAtTimestamps(Array.from({ length: count }, (_, n) => ((n + 0.5) / count) * duration))) {
      if (gone()) break;
      if (frame) ctx.drawImage(frame.canvas, i * width, 0);
      i++;
    }
    return true;
  } catch {
    return false;
  } finally {
    input.dispose();
  }
}

/** Bits per second and size (the short side) for a part this long. */
function shapeFor(seconds: number, sourceBits: number) {
  const room = (TARGET * 8) / seconds - AUDIO_BITS;
  // no point in spending far more than the original did
  const bits = Math.round(Math.min(room, 8_000_000, Math.max(1_500_000, sourceBits * 1.5)));
  return { bits, shortSide: room >= 4_000_000 ? 1080 : 720 };
}

export async function trimVideo(
  file: File,
  range: Range,
  { duration, onProgress, signal }: { duration: number; onProgress?: (done: number) => void; signal?: AbortSignal },
): Promise<File> {
  const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new TrimError("There is no picture in that file.");
    const seconds = range.end - range.start;
    const sourceBits = (file.size * 8) / duration;
    const mayFit = (sourceBits * seconds) / 8 < LIMIT * 1.2;
    const run = (options: Partial<ConversionOptions>) => convert(input, range, options, { onProgress, signal });

    if (mayFit && playsEverywhere(await video.getCodec())) {
      const copied = await run({ copy: { mode: "forced", boundaryPolicy: "shrink", boundaryTolerance: DRIFT } });
      if (copied && copied.size <= LIMIT) return named(copied, file);
    }

    let { bits, shortSide } = shapeFor(seconds, sourceBits);
    for (let attempt = 0; attempt < 2; attempt++) {
      const made = await run({
        video: await encoding(video, bits, shortSide),
        // the sound is copied when it can be: Safari before 26 can't encode it
        copy: { boundaryPolicy: "shrink", boundaryTolerance: DRIFT },
      });
      if (!made) break;
      if (made.size <= LIMIT) return named(made, file);
      bits = Math.round(((bits * LIMIT) / made.size) * 0.85);
      shortSide = 720;
    }

    // a browser that can't encode: start at the next key frame instead, never before the cut
    const start = mayFit ? await nextKeyFrame(video, range) : null;
    if (start !== null) {
      // sound and picture both begin there
      const near = await run({ trim: { start, end: range.end }, copy: { mode: "forced", boundaryPolicy: "shrink", boundaryTolerance: DRIFT } });
      if (near && near.size > 0 && near.size <= LIMIT) return named(near, file);
    }
    throw new TrimError("This browser can't cut that video. Try a different part, or another browser.");
  } finally {
    input.dispose();
  }
}

/** The first moment in this part that a copy of it could begin at. Null when there is none. */
async function nextKeyFrame(track: InputVideoTrack, { start, end }: Range): Promise<number | null> {
  const { EncodedPacketSink } = await import("mediabunny");
  const sink = new EncodedPacketSink(track);
  const before = await sink.getKeyPacket(start);
  const next = before && before.timestamp < start ? await sink.getNextKeyPacket(before) : (before ?? (await sink.getFirstKeyPacket()));
  return next !== null && next.timestamp < end ? next.timestamp : null;
}

const playsEverywhere = (codec: string | null) => codec === "avc" || codec === "hevc";

async function encoding(track: InputVideoTrack, bits: number, shortSide: number): Promise<ConversionOptions["video"]> {
  const { Quality } = await import("mediabunny");
  const [width, height, hdr, stats] = await Promise.all([
    track.getDisplayWidth(),
    track.getDisplayHeight(),
    track.hasHighDynamicRange(),
    track.computePacketStats(60),
  ]);
  const scale = Math.min(1, shortSide / Math.min(width, height));
  const even = (n: number) => Math.round((n * scale) / 2) * 2;
  let canvas: OffscreenCanvas | null = null;
  return {
    codec: "avc",
    quality: new Quality({ bitrate: bits }),
    width: even(width),
    height: even(height),
    fit: "fill",
    keyFrameInterval: 2,
    ...(stats.averagePacketRate > 40 ? { frameRate: 30 } : {}),
    // H.264 is 8-bit: paint an iPhone's HDR picture first, so its colours are turned into ordinary ones
    ...(hdr
      ? {
          process: (sample) => {
            canvas ??= new OffscreenCanvas(sample.displayWidth, sample.displayHeight);
            sample.draw(canvas.getContext("2d")!, 0, 0, canvas.width, canvas.height);
            return canvas;
          },
        }
      : {}),
  };
}

/** One pass over the file. Null when this browser can't keep both picture and sound this way. */
async function convert(
  input: Input,
  range: Range,
  options: Partial<ConversionOptions>,
  { onProgress, signal }: { onProgress?: (done: number) => void; signal?: AbortSignal },
): Promise<Blob | null> {
  const { BufferTarget, Conversion, Mp4OutputFormat, Output } = await import("mediabunny");
  signal?.throwIfAborted();
  const target = new BufferTarget();
  const conversion = await Conversion.init({
    input,
    output: new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target }),
    // an iPhone adds a second, spatial sound track that nothing else plays
    tracks: "primary",
    trim: range,
    // where it was filmed and on what stays with her
    tags: {},
    showWarnings: false,
    ...options,
  });
  if (!conversion.isValid || conversion.discardedTracks.length > 0) return null;
  conversion.onProgress = (done) => onProgress?.(done);
  const stop = () => void conversion.cancel();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    signal?.throwIfAborted();
    await conversion.execute();
  } finally {
    signal?.removeEventListener("abort", stop);
  }
  signal?.throwIfAborted();
  return target.buffer ? new Blob([target.buffer], { type: "video/mp4" }) : null;
}

const named = (blob: Blob, from: File) => new File([blob], `${from.name.replace(/\.[^.]*$/, "")}.mp4`, { type: "video/mp4" });
