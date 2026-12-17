import { parseAnswers, type StartAnswers } from "./state";

/**
 * The start funnel's answers, kept in this browser tab: they survive a
 * reload, the back button and a return from sign-up, and go with the tab.
 * Read with useSyncExternalStore; the server knows no answers (null).
 */
const KEY = "repget-start";

/** For a browser that refuses storage: the answers last as long as the page. */
let memory: string | null = null;
let cached: { raw: string | null; answers: StartAnswers } = { raw: null, answers: {} };
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return window.sessionStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function subscribeAnswers(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The same object until something changes, as useSyncExternalStore needs. */
export function readAnswers(): StartAnswers {
  const raw = read();
  if (cached.raw !== raw) cached = { raw, answers: parseAnswers(raw) };
  return cached.answers;
}

export function saveAnswers(answers: StartAnswers): void {
  memory = JSON.stringify(answers);
  try {
    window.sessionStorage.setItem(KEY, memory);
  } catch {
    // Kept in memory.
  }
  for (const listener of listeners) listener();
}
