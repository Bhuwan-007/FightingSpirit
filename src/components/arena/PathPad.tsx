"use client";

import { useState } from "react";
import { AHEAD, cleanPath, FIELD, flightTime, HEAD, lengthOf, MAX_PATH, MIN_PATH, PACES, READY_PATHS, STARTS, tidy, type Pace, type Path, type Start } from "@/game/path";

const TEAL = "#35c9b4";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
/** The ground seen from above. Draw on it, and the attack flies that way. */
export default function PathPad({ value, onChange }: { value: Path; onChange: (p: Path) => void }) {
  const [pen, setPen] = useState<number[] | null>(null);
  const { from, pace } = value;
  const top = FIELD[from] + FIELD.wide;
  const points = pen ? tidy(pen, from) : value.points;
  const long = lengthOf(points);
  const at = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width - 0.5) * FIELD.wide, top - ((e.clientY - r.top) / r.height) * FIELD.wide];
  };
  const drawn = (p: number[]) => p.map((n, i) => (i % 2 ? top - n : n + FIELD.wide / 2));
  const line = drawn(points).join(" ");
  const [ax, ay, bx, by] = drawn(points).slice(-4);
  const turn = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
  const [me, them] = [{ x: 8, y: top }, { x: 8, y: from === "me" ? top - AHEAD : top }];
  const set = (over: Partial<Path>) => onChange(cleanPath({ ...value, ...over }));
  return (
    <div className="mt-3 flex flex-wrap gap-4">
      <svg
        viewBox={`0 0 ${FIELD.wide} ${FIELD.wide}`} role="img" aria-label={`The path of the attack, ${long.toFixed(0)} metres long. Draw here to change it`}
        className="aspect-square w-full max-w-72 self-start cursor-crosshair touch-none select-none rounded-md bg-[#0d0f16] ring-1 ring-white/20"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setPen(at(e));
        }}
        onPointerMove={(e) => {
          if (!pen) return;
          const [x, z] = at(e);
          if (pen.length < 1000 && Math.hypot(x - pen[pen.length - 2], z - pen[pen.length - 1]) >= 0.15) setPen([...pen, x, z]);
        }}
        onPointerUp={() => {
          if (pen && lengthOf(tidy(pen, from)) >= MIN_PATH) set({ points: tidy(pen, from) });
          setPen(null);
        }}
        onPointerCancel={() => setPen(null)}
      >
        {[2, 4, 6, 8, 10, 12, 14].map((n) => <path key={n} d={`M${n} 0V16M0 ${n}H16`} stroke="#fff" strokeOpacity={0.07} strokeWidth={0.04} />)}
        {points.length >= 4 && (
          <>
            <polyline points={line} fill="none" stroke={TEAL} strokeOpacity={0.22} strokeWidth={HEAD * 2} strokeLinecap="round" strokeLinejoin="round" />
            <polyline points={line} fill="none" stroke={TEAL} strokeWidth={0.18} strokeLinecap="round" strokeLinejoin="round" />
            <path d="M0.5 0L-0.35 0.4V-0.4Z" fill="#fff" transform={`translate(${bx} ${by}) rotate(${turn})`} />
          </>
        )}
        {from === "me" && <><circle cx={me.x} cy={me.y} r={0.35} fill={TEAL} /><text x={me.x} y={me.y + 1.1} fill="#fff" fontSize={0.75} textAnchor="middle">You</text></>}
        <circle cx={them.x} cy={them.y} r={0.35} fill="#ff8a3d" />
        <text x={them.x + 0.6} y={them.y + 0.25} fill="#fff" fontSize={0.75}>Them</text>
      </svg>
      <div className="min-w-44 flex-1 space-y-3 text-sm">
        <p className="text-slate-300">Seen from above. Hold and draw: the attack follows your line. The wide band is what it hits.</p>
        <p className="tabular-nums">{long.toFixed(1)} of {MAX_PATH} m, {flightTime({ points, from, pace }).toFixed(1)}s in the air{long > MAX_PATH - 0.1 && <span className="text-[#ffb86b]">. Longest it can be</span>}</p>
        {([["Starts", STARTS, from, (k: string) => onChange(cleanPath({ points: tidy(READY_PATHS[k as Start][0][1], k as Start), from: k, pace }))], ["Speed", PACES, pace, (k: string) => set({ pace: k as Pace })]] as const).map(([title, all, now, pick]) => (
          <div key={title}>
            <p className="mb-1 text-slate-300">{title}</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(all).map(([k, v]) => (
                <button key={k} type="button" aria-pressed={now === k} onClick={() => now !== k && pick(k)} className={`rounded-md bg-white/10 px-3 py-1.5 hover:bg-white/20 ${FOCUS}`} style={now === k ? { boxShadow: `inset 0 0 0 2px ${TEAL}`, color: TEAL } : undefined}>{v.name}</button>
              ))}
            </div>
          </div>
        ))}
        <div>
          <p className="mb-1 text-slate-300">Or begin with</p>
          <div className="flex flex-wrap gap-1.5">
            {READY_PATHS[from].map(([name, p]) => <button key={name} type="button" onClick={() => set({ points: tidy(p, from) })} className={`rounded-md bg-white/10 px-3 py-1.5 hover:bg-white/20 ${FOCUS}`}>{name}</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}
