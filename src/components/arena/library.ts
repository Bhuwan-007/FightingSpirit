// The player's own techniques, kept in this browser.
import { clean, READY, type Made } from "@/game/custom";

const KEY = "arena-techniques";
const MOST = 60;
const EMPTY: Made[] = [];
let mine: Made[] | null = null;
const listeners = new Set<() => void>();

function load(): Made[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.slice(0, MOST).flatMap((t) => clean(t) ?? []) : [];
  } catch {
    return [];
  }
}
export const library = {
  get: () => (mine ??= load()),
  getServer: () => EMPTY,
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  find: (id: string): Made | null => READY.find((t) => t.id === id) ?? library.get().find((t) => t.id === id) ?? null,
  /** False if the browser refused to store it. It still works until the page closes. */
  save(t: Made): boolean {
    const now = library.get();
    return library.write(now.some((x) => x.id === t.id) ? now.map((x) => (x.id === t.id ? t : x)) : [t, ...now].slice(0, MOST));
  },
  remove: (id: string) => library.write(library.get().filter((t) => t.id !== id)),
  write(next: Made[]): boolean {
    mine = next;
    for (const fn of listeners) fn();
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  },
};
