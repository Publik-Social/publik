"use client";

/**
 * The one audio player. It lives outside React, so an episode keeps
 * playing while she reads on, and every Listen button and the pill show
 * the same thing. Where she got to stays in this browser only.
 */
import { useSyncExternalStore } from "react";

export type Track = {
  /** the post it belongs to: progress is kept under this */
  key: string;
  src: string;
  title: string;
  /** the show, or who posted it */
  by: string;
  /** its page, on this site */
  href: string;
  /** a picture for the lock screen */
  image: string | null;
  seconds: number | null;
};

type State = {
  track: Track | null;
  playing: boolean;
  /** played to the end just now */
  ended: boolean;
  failed: boolean;
  time: number;
  duration: number;
  rate: number;
  /** the episode page she is on: that page is the player, so the pill stays out of the way */
  page: string | null;
  /** where she left each unfinished episode, by key */
  places: Record<string, number>;
};
type Saved = { track: Track; time: number; duration: number; at: number };

const KEY = "publik:listening";
const RATE_KEY = "publik:listening-rate";
const KEEP = 40;
export const RATES = [1, 1.25, 1.5, 2, 0.8];

const EMPTY: State = { track: null, playing: false, ended: false, failed: false, time: 0, duration: 0, rate: 1, page: null, places: {} };
let state = EMPTY;
let audio: HTMLAudioElement | null = null;
let booted = false;
let savedAt = 0;
/** where to start once the file's length is known */
let seekTo: number | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

function readSaved(): Record<string, Saved> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Saved>;
  } catch {
    return {};
  }
}

function save() {
  const { track, time, duration } = state;
  if (!track) return;
  savedAt = Date.now();
  const all = readSaved();
  // the first seconds and the last ones are not a place worth coming back to
  if (time < 5 || (duration > 0 && duration - time < 15)) delete all[track.key];
  else all[track.key] = { track, time, duration, at: savedAt };
  const newest = Object.entries(all).sort(([, a], [, b]) => b.at - a.at).slice(0, KEEP);
  store(Object.fromEntries(newest));
}

const placesIn = (all: Record<string, Saved>) => Object.fromEntries(Object.entries(all).map(([key, s]) => [key, s.time]));

function store(all: Record<string, Saved>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
  set({ places: placesIn(all) });
}

/** Bring back the episode she didn't finish, paused. */
function boot() {
  if (booted) return;
  booted = true;
  let rate = 1;
  try {
    rate = Number(localStorage.getItem(RATE_KEY)) || 1;
  } catch {}
  const all = readSaved();
  const last = Object.values(all).sort((a, b) => b.at - a.at)[0];
  set({ rate, places: placesIn(all), ...(last && !state.track && { track: last.track, time: last.time, duration: last.duration }) });
}

function element(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = "metadata";
  audio.addEventListener("loadedmetadata", () => {
    if (seekTo != null) audio!.currentTime = seekTo;
    seekTo = null;
    // a stream without a known length says Infinity
    set({ duration: Number.isFinite(audio!.duration) ? audio!.duration : state.duration });
  });
  audio.addEventListener("timeupdate", () => {
    if (seekTo != null) return;
    set({ time: audio!.currentTime });
    if (state.playing && Date.now() - savedAt > 5000) save();
  });
  audio.addEventListener("play", () => set({ playing: true, ended: false, failed: false }));
  audio.addEventListener("pause", () => {
    set({ playing: false });
    if (!audio!.ended) save();
  });
  audio.addEventListener("ended", () => {
    set({ playing: false, ended: true, time: state.duration });
    save();
  });
  audio.addEventListener("error", () => {
    if (audio!.getAttribute("src")) set({ playing: false, failed: true });
  });
  window.addEventListener("pagehide", save);
  return audio;
}

/** The lock screen and headphone buttons. */
function announce(track: Track) {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.by,
    artwork: track.image ? [{ src: new URL(track.image, location.href).href }] : [],
  });
  const on = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {} // an action this browser doesn't know
  };
  on("play", () => play(track));
  on("pause", pause);
  on("seekbackward", (d) => skip(-(d.seekOffset ?? 15)));
  on("seekforward", (d) => skip(d.seekOffset ?? 30));
  on("seekto", (d) => d.seekTime != null && seek(d.seekTime));
}

function load(track: Track, at: number) {
  const a = element();
  if (state.track && state.track.key !== track.key && state.playing) save();
  seekTo = at;
  a.src = track.src;
  a.defaultPlaybackRate = a.playbackRate = state.rate;
  set({ track, time: at, duration: track.seconds ?? 0, ended: false, failed: false });
}

/** Play an episode: from `at`, else from where she left it. Must run in a tap or click. */
export function play(track: Track, at?: number) {
  const a = element();
  const loaded = state.track?.key === track.key && a.getAttribute("src");
  if (!loaded || state.failed) load(track, at ?? (state.track?.key === track.key && !state.ended ? state.time : (state.places[track.key] ?? 0)));
  else if (state.ended && at == null) seek(0);
  else if (at != null) seek(at);
  announce(track);
  a.play().catch((e: Error) => {
    // a newer play or pause replaced this one: not a failure
    if (e.name !== "AbortError") set({ playing: false, failed: true });
  });
}

export function pause() {
  audio?.pause();
}

export function toggle(track: Track) {
  if (state.track?.key === track.key && state.playing) pause();
  else play(track);
}

export function seek(to: number) {
  const time = Math.max(0, state.duration ? Math.min(to, state.duration) : to);
  if (audio && audio.readyState > 0) audio.currentTime = time;
  else seekTo = time;
  set({ time, ended: false });
}

export function skip(by: number) {
  seek(state.time + by);
}

export function nextRate() {
  const rate = RATES[(RATES.indexOf(state.rate) + 1) % RATES.length];
  if (audio) audio.defaultPlaybackRate = audio.playbackRate = rate;
  try {
    localStorage.setItem(RATE_KEY, String(rate));
  } catch {}
  set({ rate });
}

/** Take it out of the pill, and don't bring it back. */
export function dismiss() {
  const key = state.track?.key;
  audio?.pause();
  audio?.removeAttribute("src");
  const all = readSaved();
  if (key) delete all[key];
  store(all);
  set({ track: null, playing: false, ended: false, failed: false, time: 0, duration: 0 });
}

export function setPage(page: string | null) {
  if (state.page !== page) set({ page });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  boot();
  return () => void listeners.delete(listener);
}

/** Read one plain value from the player; the component redraws only when that value changes. */
export function usePlayer<T extends string | number | boolean | null | Track>(read: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => read(state), () => read(EMPTY));
}
