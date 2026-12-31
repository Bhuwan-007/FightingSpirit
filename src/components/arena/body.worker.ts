// Grows the bodies of curses away from the picture, so that nothing stutters while it happens.
import type { CurseId } from "@/game/curses";
import { creature } from "./bestiary";
import { grow } from "./flesh";

const post = self as unknown as { postMessage(m: Grown, move: Transferable[]): void };
export interface Grown { id: CurseId; parts: Record<string, { array: Float32Array | Uint16Array; size: number }>; index: Uint32Array }
self.onmessage = (e: MessageEvent<CurseId>) => {
  const c = creature(e.data);
  const g = grow(c.bones, c.lumps, c.parts, c.cell);
  const parts = Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, { array: a.array as Float32Array, size: a.itemSize }]));
  const index = Uint32Array.from(g.index!.array);
  post.postMessage({ id: e.data, parts, index }, [...Object.values(parts).map((p) => p.array.buffer), index.buffer]);
};
