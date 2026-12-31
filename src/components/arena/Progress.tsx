"use client";

// The level a player has reached: on the menu, and what a match added to it.
import { useEffect, useState } from "react";
import { LEVELS, levelAt } from "@/game/progress";
import type { Result } from "./controller";

/** How far a number of points is into its level, 0 to 1. */
const into = (points: number) => {
  const at = levelAt(points);
  const next = LEVELS[at + 1];
  return next ? (points - LEVELS[at].from) / (next.from - LEVELS[at].from) : 1;
};

export function LevelBar({ points }: { points: number }) {
  const at = levelAt(points);
  const next = LEVELS[at + 1];
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-xl font-semibold text-[#d9d0ff]">{LEVELS[at].name}</span>
        <span className="text-sm tabular-nums text-slate-300">{next ? `${points} of ${next.from} points` : `${points} points, the deepest level`}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-sm bg-black/50 ring-1 ring-white/15" role="progressbar" aria-label="Progress to the next level" aria-valuenow={Math.round(into(points) * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-[#a78bff] transition-[width] duration-1000 ease-out" style={{ width: `${into(points) * 100}%` }} />
      </div>
      {next && <p className="mt-2 text-sm text-slate-300"><b className="text-slate-100">{next.name}</b> opens: {next.opens.charAt(0).toLowerCase() + next.opens.slice(1)}.</p>}
    </div>
  );
}

export function Earned({ result }: { result: Result }) {
  const [shown, setShown] = useState(result.before);
  useEffect(() => {
    const t = setTimeout(() => setShown(result.after), 350);
    return () => clearTimeout(t);
  }, [result]);
  const up = result.to > result.from;
  return (
    <div className="mt-4 text-left">
      <ul className="space-y-1 text-sm text-slate-200">
        {result.gain.lines.map((l) => <li key={l.text} className="flex justify-between gap-4"><span>{l.text}</span>{l.points > 0 && <span className="tabular-nums">+{l.points}</span>}</li>)}
        {result.gain.why && <li className="flex justify-between gap-4 text-slate-300"><span>{result.gain.why}</span><span className="tabular-nums">×{result.gain.factor}</span></li>}
        <li className="flex justify-between gap-4 border-t border-white/15 pt-1.5 text-base font-semibold"><span>Cursed energy</span><span className="tabular-nums text-[#d9d0ff]">+{result.gain.points}</span></li>
      </ul>
      {up && <p className="mt-4 rounded-md bg-[#a78bff]/20 p-3 text-center ring-1 ring-[#a78bff]/60"><b className="block text-lg text-[#e4dcff]">{LEVELS[result.to].name}</b><span className="text-sm">{LEVELS[result.to].opens}</span></p>}
      <div className="mt-4"><LevelBar points={shown} /></div>
    </div>
  );
}
