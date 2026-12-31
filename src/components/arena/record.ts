// How far the player has come, kept in this browser: points of cursed energy, and which curses they have beaten.
import { CURSE_IDS, type CurseId } from "@/game/curses";

export interface Record_ { points: number; beaten: Partial<Record<CurseId, number>> }
const KEY = "arena-progress";
const NEW: Record_ = { points: 0, beaten: {} };
let now: Record_ | null = null;
const listeners = new Set<() => void>();

const whole = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1e6, Math.floor(v))) : 0);
function load(): Record_ {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Record_> | null;
    if (!raw || typeof raw !== "object") return NEW;
    return { points: whole(raw.points), beaten: Object.fromEntries(CURSE_IDS.flatMap((id) => { const n = whole(raw.beaten?.[id]); return n ? [[id, n]] : []; })) };
  } catch {
    return NEW;
  }
}
export const record = {
  get: () => (now ??= load()),
  getServer: () => NEW,
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  add(points: number, beaten: CurseId | null) {
    const was = record.get();
    now = { points: was.points + points, beaten: beaten ? { ...was.beaten, [beaten]: (was.beaten[beaten] ?? 0) + 1 } : was.beaten };
    try {
      localStorage.setItem(KEY, JSON.stringify(now));
    } catch { /* it still counts until the page closes */ }
    for (const fn of listeners) fn();
  },
};
