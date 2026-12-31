/**
 * Browser side of an episode's upload (lib/audio-upload): one piece after
 * another, and after a lost connection it waits, asks how far it got, and
 * carries on from there.
 */
import { AUDIO_PIECE_BYTES } from "@/lib/audio-limits";

/** The server said no, and trying again won't help. */
class Refused extends Error {}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function uploadAudio(
  file: File,
  { signal, onProgress, onWaiting }: { signal: AbortSignal; onProgress: (bytes: number) => void; onWaiting: (waiting: boolean) => void },
): Promise<string> {
  const read = async (res: Response) => {
    const json = (await res.json().catch(() => ({}))) as { id: string; ext: string; received: number; done?: boolean; error?: string };
    if (res.ok) return json;
    // 400: a piece broke off on the way; 5xx: the server is restarting. Both pass.
    const passes = res.status === 400 || (res.status >= 500 && res.status !== 507);
    throw passes ? new Error() : new Refused(json.error ?? "The upload didn’t work. Try again.");
  };
  /** try until it works, waiting longer each time, for as long as she keeps the page open */
  const persist = async <T>(step: () => Promise<T>): Promise<T> => {
    for (let tries = 0; ; tries++) {
      try {
        const result = await step();
        onWaiting(false);
        return result;
      } catch (e) {
        if (signal.aborted || e instanceof Refused) throw e;
        onWaiting(true);
        await wait(Math.min(15_000, 1000 * 2 ** tries));
        if (signal.aborted) throw e;
      }
    }
  };

  const { id, ext } = await persist(async () =>
    read(await fetch("/api/audio", { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size }) })),
  );
  signal.addEventListener("abort", () => void fetch(`/api/audio/${id}?ext=${ext}`, { method: "DELETE" }).catch(() => {}));
  let sent = 0;
  for (;;) {
    const r = await persist(async () => {
      try {
        const piece = file.slice(sent, sent + AUDIO_PIECE_BYTES);
        return await read(await fetch(`/api/audio/${id}?ext=${ext}&offset=${sent}&total=${file.size}`, { method: "PUT", signal, body: piece }));
      } catch (e) {
        // the piece may have arrived although its answer didn't
        if (!(e instanceof Refused) && !signal.aborted) {
          const now = await fetch(`/api/audio/${id}?ext=${ext}`, { signal }).then(read, () => null);
          if (now) sent = now.received;
        }
        throw e;
      }
    });
    sent = r.received;
    onProgress(sent);
    if (r.done) return id;
  }
}

/** How long it is, in seconds, read by the browser; null when it can't play the file. */
export function audioSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (seconds: number | null) => {
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    audio.preload = "metadata";
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : null);
    audio.onerror = () => done(null);
    audio.src = url;
  });
}
