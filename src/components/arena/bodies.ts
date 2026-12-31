// The grown bodies of curses, kept for as long as the page is open: growing one takes a good part of a second.
import * as THREE from "three";
import { CURSE_IDS, type CurseId } from "@/game/curses";
import { creature } from "./bestiary";
import type { Grown } from "./body.worker";
import { grow } from "./flesh";

const done = new Map<CurseId, THREE.BufferGeometry>();
let worker: Worker | null = null;

/** Grows all of them in the background, before they are needed. */
export function warm() {
  if (worker || typeof Worker === "undefined") return;
  worker = new Worker(new URL("./body.worker.ts", import.meta.url), { type: "module" });
  let left = CURSE_IDS.length;
  worker.onmessage = ({ data }: MessageEvent<Grown>) => {
    if (!done.has(data.id)) {
      const g = new THREE.BufferGeometry();
      for (const [k, { array, size }] of Object.entries(data.parts)) g.setAttribute(k, new THREE.BufferAttribute(array, size));
      done.set(data.id, g.setIndex(new THREE.BufferAttribute(data.index, 1)));
    }
    if (--left === 0) worker?.terminate();
  };
  // Without it they are grown when they are first seen.
  worker.onerror = () => worker?.terminate();
  for (const id of CURSE_IDS) worker.postMessage(id);
}
export const grown = (id: CurseId) => done.has(id);
export function bodyOf(id: CurseId) {
  let g = done.get(id);
  if (!g) {
    const c = creature(id);
    done.set(id, (g = grow(c.bones, c.lumps, c.parts, c.cell)));
  }
  return g;
}
