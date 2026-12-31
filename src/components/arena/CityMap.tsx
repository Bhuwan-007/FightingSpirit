"use client";

// A small map in the corner: streets, houses and water around the player, north up. It never shows curses.
import { useEffect, useRef } from "react";
import { CITY, HALF, PITCH, AVENUE, STREET } from "@/game/city";
import type { GameController } from "./controller";

const SCALE = 2;
const SHOWN = 62;
let sheet: HTMLCanvasElement | null = null;
/** The whole city, drawn once. */
function plan() {
  if (sheet) return sheet;
  sheet = document.createElement("canvas");
  sheet.width = sheet.height = HALF * 2 * SCALE;
  const g = sheet.getContext("2d")!;
  const fill = (color: string, x0: number, x1: number, z0: number, z1: number) => { g.fillStyle = color; g.fillRect((x0 + HALF) * SCALE, (z0 + HALF) * SCALE, (x1 - x0) * SCALE, (z1 - z0) * SCALE); };
  fill("#2a2740", -HALF, HALF, -HALF, HALF);
  for (let i = -3; i <= 3; i++) { fill("#4a4668", i * PITCH - AVENUE, i * PITCH + AVENUE, -HALF, HALF); fill("#4a4668", -HALF, HALF, i * PITCH - STREET, i * PITCH + STREET); }
  fill("#26382f", 101, HALF, -HALF, -101);
  for (const o of CITY.grounds) fill({ earth: "#2f4438", plaza: "#5a5478", lot: "#3b385a", pond: "#1f4f74" }[o.kind], o.x0, o.x1, o.z0, o.z1);
  for (const w of CITY.walls) if (w.kind === "water") fill("#1f4f74", w.x0, w.x1, w.z0, w.z1);
  for (const b of CITY.buildings) fill("#8d86b4", b.x0, b.x1, b.z0, b.z1);
  for (const b of CITY.buildings) for (const d of b.doors) {
    const [x, z] = d.side === "n" ? [d.at, b.z0] : d.side === "s" ? [d.at, b.z1] : [d.side === "w" ? b.x0 : b.x1, d.at];
    fill("#ffc56e", x - 1, x + 1, z - 1, z + 1);
  }
  return sheet;
}

export function CityMap({ game }: { game: GameController }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext("2d")!;
    const draw = () => {
      const me = game.state.taken?.at[0] ?? game.state.fighters[0];
      const size = c.width;
      const k = size / (SHOWN * 2);
      g.fillStyle = "#0e0c18";
      g.fillRect(0, 0, size, size);
      g.drawImage(plan(), -(me.x + HALF - SHOWN) * k, -(me.z + HALF - SHOWN) * k, HALF * 2 * k, HALF * 2 * k);
      g.save();
      g.translate(size / 2, size / 2);
      g.rotate(-game.yaw);
      g.fillStyle = "#35c9b4";
      g.strokeStyle = "#07231f";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    };
    draw();
    const timer = setInterval(draw, 80);
    return () => clearInterval(timer);
  }, [game]);
  return <canvas ref={ref} width={260} height={260} role="img" aria-label="Map of the streets around you, north at the top" className="size-36 rounded-md ring-1 ring-white/30" />;
}
