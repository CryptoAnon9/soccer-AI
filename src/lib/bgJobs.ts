"use client";

import { useSyncExternalStore } from "react";

/**
 * Background jobs that outlive the page that started them (like a search on Instagram that keeps
 * loading while you check another tab). A job keeps running when you switch tabs; coming back
 * shows it still working, or its result. Jobs also live on the server (saved searches), and
 * `resumeJob` reconnects to one after a refresh or after the app was closed.
 */
export type Job<T> = { status: "running" | "done" | "error"; result?: T; request?: unknown; started: number };

const jobs = new Map<string, Job<unknown>>();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

export function useJob<T>(key: string | null): Job<T> | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (key ? (jobs.get(key) as Job<T> | undefined) : undefined),
    () => undefined,
  );
}

export function setJob<T>(key: string, job: Job<T>) {
  jobs.set(key, job);
  emit();
}

export const getJob = <T,>(key: string) => jobs.get(key) as Job<T> | undefined;

/** Starts a job unless one with this key is already running. */
export function runJob<T>(key: string, request: unknown, work: () => Promise<T>, isError: (r: T) => boolean = () => false) {
  if (jobs.get(key)?.status === "running") return;
  setJob<T>(key, { status: "running", request, started: Date.now() });
  work()
    .then((result) => setJob(key, { status: isError(result) ? "error" : "done", result, request, started: Date.now() }))
    .catch(() => setJob(key, { status: "error", result: { error: "Something went wrong. Try again." } as T, request, started: Date.now() }));
}

type Saved<T> = { status: "running" | "done" | "error" | "none"; result?: T; request?: unknown };
const polling = new Set<string>();

/**
 * Reconnects to a search saved on the server (after a refresh, or a search started in the other app).
 * If it's still running, checks every 3 seconds until it finishes. Does nothing if this tab already
 * knows about the job.
 */
export async function resumeJob<T>(key: string, url: string): Promise<"none" | "found"> {
  if (jobs.has(key)) return "found";
  const saved = (await fetch(url, { cache: "no-store" }).then((r) => r.json()).catch(() => null)) as Saved<T> | null;
  if (!saved || saved.status === "none" || jobs.has(key)) return jobs.has(key) ? "found" : "none";
  if (saved.status !== "running") {
    setJob<T>(key, { status: saved.status, result: saved.result, request: saved.request, started: Date.now() });
    return "found";
  }
  setJob<T>(key, { status: "running", request: saved.request, started: Date.now() });
  if (polling.has(key)) return "found";
  polling.add(key);
  const started = Date.now();
  const tick = async () => {
    if (jobs.get(key)?.status !== "running" || Date.now() - started > 3 * 60 * 1000) return polling.delete(key);
    const s = (await fetch(url, { cache: "no-store" }).then((r) => r.json()).catch(() => null)) as Saved<T> | null;
    if (s && s.status !== "running" && s.status !== "none" && jobs.get(key)?.status === "running") {
      setJob<T>(key, { status: s.status, result: s.result, request: s.request, started: Date.now() });
      return polling.delete(key);
    }
    window.setTimeout(tick, 3000);
  };
  window.setTimeout(tick, 3000);
  return "found";
}
