"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { blank, finish, fromCode, MAX_NAME, nameProblem, newId, READY, toCode, type Made } from "@/game/custom";
import {
  layer, LIES, MAX_LAYERS, MAX_LINE, MAX_WORD, MOMENTS, MOTIONS, PLACES, RANGE, SHAPES, VOICES,
  type Dial, type Drawing, type Layer, type Look, type Shape,
} from "@/game/look";
import {
  AFTER, BUDGET, buildPrice, COUNTERS, countersFor, EFFECTS, energyCost, isAimed, lasts, LINKS, longest, MAX_PARTS, MAX_STEPS, pathOf, REACHES, SEALABLE, stages, stepLasts, TRIGGERS, validate, vowProblem, VOWS,
  type EffectKind, type Step, type Technique,
} from "@/game/techniques";
import { STRAIGHT } from "@/game/path";
import { TOO_STRONG, TRIAL_FIGHTS, WEAK } from "@/game/trial";
import { GameController } from "./controller";
import type { FighterId } from "./fighters";
import { CloseUp, PRIMARY, SECONDARY } from "./Hud";
import { library } from "./library";
import PathPad from "./PathPad";
import Scene from "./Scene";
import { painted } from "./shapes";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const FIELD = `w-full rounded-md bg-[#0d0f16] px-3 py-2 text-white ring-1 ring-white/20 ${FOCUS}`;
const TEAL = "#35c9b4";
const keys = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];

function Tile({ on, title, text, note, disabled, onClick }: { on: boolean; title: string; text?: string; note?: string | null; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
      className={`rounded-md bg-[#1d2130] p-2.5 text-left ring-1 ring-white/10 enabled:hover:bg-[#272c40] disabled:opacity-45 ${FOCUS}`}
      style={on ? { boxShadow: `inset 0 0 0 2px ${TEAL}` } : undefined}
    >
      <span className="block font-semibold" style={on ? { color: TEAL } : undefined}>{title}</span>
      {text && <span className="mt-0.5 block text-sm leading-snug text-slate-300">{text}</span>}
      {note && <span className="mt-0.5 block text-sm leading-snug text-[#ffb86b]">{note}</span>}
    </button>
  );
}

function Slider({ label, value, min, max, step, unit = "", onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (n: number) => void }) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between text-slate-300">{label}<span className="tabular-nums text-white">{+value.toFixed(2)}{unit}</span></span>
      <input type="range" className="mt-1 w-full accent-[#35c9b4]" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Pick<T extends string>({ label, from, value, onChange }: { label: string; from: Record<T, string>; value: T; onChange: (v: T) => void }) {
  return (
    <label className="block text-sm text-slate-300">
      {label}
      <select className={`${FIELD} mt-1`} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {keys(from).map((k) => <option key={k} value={k}>{from[k]}</option>)}
      </select>
    </label>
  );
}

function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-300">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className={`h-9 w-12 cursor-pointer rounded bg-transparent ${FOCUS}`} />
      {label}
    </label>
  );
}

function Picture({ of, className }: { of: Pick<Layer, "shape" | "word" | "drawing" | "color" | "shade" | "glow">; className: string }) {
  const { shape, word, drawing, color, shade, glow } = of;
  const url = useMemo(() => painted({ shape, word, drawing, color, shade, glow }).toDataURL(), [shape, word, drawing, color, shade, glow]);
  // eslint-disable-next-line @next/next/no-img-element -- drawn in the browser a moment ago
  return <img src={url} alt="" draggable={false} className={`object-contain ${className}`} />;
}

/** Draw anything: a seal, a monster, a crest. It becomes a layer like every other shape. */
function Pad({ value, color, onChange }: { value: Drawing; color: string; onChange: (d: Drawing) => void }) {
  const [pen, setPen] = useState<number[] | null>(null);
  const at = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100].map((n) => Math.max(0, Math.min(100, Math.round(n))));
  };
  const lines = pen ? [...value, pen] : value;
  return (
    <div>
      <svg
        viewBox="0 0 100 100" role="img" aria-label="Drawing pad"
        className="aspect-square w-full max-w-72 cursor-crosshair touch-none rounded-md bg-[#0d0f16] ring-1 ring-white/20"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setPen(at(e));
        }}
        onPointerMove={(e) => {
          if (!pen) return;
          const [x, y] = at(e);
          if (Math.hypot(x - pen[pen.length - 2], y - pen[pen.length - 1]) >= 2) setPen([...pen, x, y]);
        }}
        onPointerUp={() => {
          if (pen) onChange([...value, pen]);
          setPen(null);
        }}
        onPointerCancel={() => setPen(null)}
      >
        <path d="M50 0V100M0 50H100" stroke="#fff" strokeOpacity={0.08} strokeWidth={0.5} />
        {lines.map((s, i) => (
          <polyline key={i} points={(s.length === 2 ? [...s, s[0] + 0.1, s[1]] : s).join(" ")} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>
      <div className="mt-2 flex gap-2">
        <button type="button" className={SMALL} disabled={!value.length} onClick={() => onChange(value.slice(0, -1))}>Undo stroke</button>
        <button type="button" className={SMALL} disabled={!value.length} onClick={() => onChange([])}>Clear</button>
      </div>
    </div>
  );
}
const SMALL = `rounded-md bg-white/10 px-3 py-1.5 text-sm enabled:hover:bg-white/20 disabled:opacity-40 ${FOCUS}`;
const H = ({ children, hint }: { children: React.ReactNode; hint?: string }) => (
  <h3 className="mb-2 mt-6 font-semibold first:mt-0">{children}{hint && <span className="ml-2 text-sm font-normal text-slate-300">{hint}</span>}</h3>
);

/** The parts of a technique that belong to one step. */
type Body = Pick<Technique, "effects" | "reach" | "path" | "duration">;

/** What one step does, and how it gets there. */
function StepRules({ t, set, taken }: { t: Technique; set: (over: Partial<Body>) => void; taken: Set<EffectKind> }) {
  const toggle = (kind: EffectKind) => {
    const has = t.effects.some((p) => p.kind === kind);
    const lim = EFFECTS[kind].power;
    const effects = has ? t.effects.filter((p) => p.kind !== kind) : [...t.effects, { kind, ...(lim ? { power: lim.start } : {}), ...(kind === "seal" ? { move: "heavy" as const } : {}) }];
    set({ effects, duration: Math.min(t.duration, effects.length ? longest({ ...t, effects }) : t.duration) });
  };
  return (
    <>
      <H hint={`${t.effects.length} of ${MAX_PARTS}`}>What does it do?</H>
      <div className="grid gap-2 sm:grid-cols-2">
        {keys(EFFECTS).map((k) => {
          const on = t.effects.some((p) => p.kind === k);
          return <Tile key={k} on={on} disabled={!on && (t.effects.length >= MAX_PARTS || taken.has(k))} title={EFFECTS[k].name} text={EFFECTS[k].about} note={!on && taken.has(k) ? "Already in another step" : null} onClick={() => toggle(k)} />;
        })}
      </div>
      <div className="mt-3 space-y-3">
        {t.effects.map((p) => {
          const lim = EFFECTS[p.kind].power;
          const change = (over: object) => set({ effects: t.effects.map((x) => (x === p ? { ...x, ...over } : x)) });
          if (lim) return <Slider key={p.kind} label={`${EFFECTS[p.kind].name}, ${lim.unit}`} value={p.power ?? lim.start} min={lim.min} max={lim.max} step={lim.step} onChange={(power) => change({ power })} />;
          if (p.kind === "seal") return <Pick key={p.kind} label="Which move is sealed" from={SEALABLE} value={p.move ?? "heavy"} onChange={(move) => change({ move })} />;
          return null;
        })}
        {t.effects.length > 0 && stepLasts(t) && <Slider label="It lasts" value={t.duration} min={1} max={longest(t)} step={1} unit="s" onChange={(duration) => set({ duration })} />}
      </div>
      {isAimed(t) && (
        <>
          <H>How does it reach them?</H>
          <div className="grid gap-2 sm:grid-cols-2">
            {keys(REACHES).map((k) => <Tile key={k} on={t.reach === k} title={k === "drawn" ? "Along my own path" : REACHES[k].name} text={REACHES[k].about} onClick={() => set({ reach: k, ...(k === "drawn" && !t.path ? { path: STRAIGHT } : {}) })} />)}
          </div>
          {t.reach === "drawn" && <PathPad value={pathOf(t)} onChange={(path) => set({ path })} />}
        </>
      )}
    </>
  );
}

function Rules({ t, set }: { t: Made; set: (over: Partial<Made>) => void }) {
  const [at, setAt] = useState(0);
  const all = stages(t);
  const k = Math.min(at, all.length - 1);
  const then = t.then ?? [];
  const link = k ? then[k - 1] : null;
  const change = (over: Partial<Step>) => set(k ? { then: then.map((x, i) => (i === k - 1 ? { ...x, ...over } : x)) } : over);
  // What lasts can only be there once in a chain.
  const taken = new Set(all.flatMap((x, i) => (i === k ? [] : x.effects.map((p) => p.kind).filter((e) => EFFECTS[e].max || e === "echo"))));
  const add = () => {
    set({ then: [...then, { when: isAimed(all[all.length - 1]) ? "hit" : "always", after: 0.3, effects: [{ kind: "damage", power: 5 }], reach: "burst", duration: 3 }] });
    setAt(all.length);
  };
  const remove = () => {
    // The drawings of that step stay, and show in every step until they are given a new one.
    const layers = t.look.layers.map((l) => (l.step === k + 1 ? { ...l, step: undefined } : l.step && l.step > k + 1 ? { ...l, step: l.step - 1 } : l));
    const left = then.filter((_, i) => i !== k - 1);
    set({ then: left.length ? left : undefined, look: { ...t.look, layers } });
    setAt(k - 1);
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Steps of the technique">
        {all.map((x, i) => (
          <div key={i} className="flex items-center gap-2">
            {i > 0 && <span className="text-sm text-slate-300">{LINKS[then[i - 1].when].name.toLowerCase()}</span>}
            <button type="button" aria-pressed={i === k} onClick={() => setAt(i)} className={`rounded-md bg-[#1d2130] px-3 py-2 text-left ring-1 ring-white/10 hover:bg-[#272c40] ${FOCUS}`} style={i === k ? { boxShadow: `inset 0 0 0 2px ${TEAL}` } : undefined}>
              <span className="block font-semibold" style={i === k ? { color: TEAL } : undefined}>Step {i + 1}</span>
              <span className="block text-sm text-slate-300">{x.effects.map((p) => EFFECTS[p.kind].name).join(" + ") || "Empty"}</span>
            </button>
          </div>
        ))}
        {all.length < MAX_STEPS && <button type="button" className={SMALL} onClick={add}>Add a step</button>}
      </div>
      {all.length === 1 && <p className="mt-2 text-sm text-slate-300">Add steps to build a chain, such as: pull them in, then strike if it caught them.</p>}
      <H>When does {k ? `step ${k + 1}` : "it"} happen?</H>
      {link ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {keys(LINKS).map((x) => {
              const why = (x === "hit" || x === "miss") && !isAimed(all[k - 1]) ? `Step ${k} has nothing that can hit or miss` : null;
              return <Tile key={x} on={link.when === x} disabled={link.when !== x && !!why} title={LINKS[x].name} text={LINKS[x].about} note={why} onClick={() => change({ when: x })} />;
            })}
          </div>
          <div className="mt-3"><Slider label="Then wait" value={link.after} min={AFTER.min} max={AFTER.max} step={AFTER.step} unit="s" onChange={(after) => change({ after })} /></div>
        </>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {keys(TRIGGERS).map((x) => <Tile key={x} on={t.trigger === x} title={TRIGGERS[x].name} text={`When ${TRIGGERS[x].when}`} onClick={() => set({ trigger: x })} />)}
        </div>
      )}
      <StepRules t={all[k]} set={change} taken={taken} />
      {k > 0 && <button type="button" className={`${SMALL} mt-4`} onClick={remove}>Remove step {k + 1}</button>}
      <div className={all.length > 1 ? "mt-8 border-t border-white/10 pt-5" : ""}>
        <H hint={`${all.length > 1 ? "For the whole technique. " : ""}Promises make it cheaper, by 35% at most`}>What do you give up?</H>
        <div className="grid gap-2 sm:grid-cols-2">
          {keys(VOWS).map((v) => {
            const on = t.vows.includes(v);
            const why = vowProblem(t, v);
            return <Tile key={v} on={on} disabled={!on && !!why} title={`${VOWS[v].name}, ${VOWS[v].off}% off`} text={VOWS[v].about} note={why && `Not now: ${why}`} onClick={() => set({ vows: on ? t.vows.filter((x) => x !== v) : [...t.vows, v] })} />;
          })}
        </div>
        {lasts(t) && (
          <>
            <H>How can they break it?</H>
            <div className="grid gap-2 sm:grid-cols-2">
              {countersFor(t).map((c) => <Tile key={c} on={t.counter === c} title={COUNTERS[c].name} text={COUNTERS[c].about} onClick={() => set({ counter: c })} />)}
            </div>
          </>
        )}
      </div>
    </>
  );
}

const DIALS: Record<Dial, [string, string]> = {
  count: ["How many", ""], size: ["Size", " m"], spread: ["Spread", " m"], height: ["Height", " m"], delay: ["Starts after", "s"], time: ["Takes", "s"], spin: ["Spin", " turns/s"],
};
const COLOURS = [["#ffd35c", "#e0672f"], ["#ff5a6e", "#7a0f2b"], ["#8fe4ff", "#2f6fb8"], ["#c9b2ff", "#5b3f9c"], ["#a8fff0", "#2fa08f"], ["#ffffff", "#8b97c9"], ["#ff8be0", "#8a2a86"], ["#3a2f52", "#120c1e"], ["#c8f06a", "#4f8a2a"]];

function randomLayer(): Layer {
  const one = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
  const [color, shade] = one(COLOURS);
  const alone = Math.random() < 0.3;
  const lie = one(["camera", "camera", "ground", "upright"] as const);
  return layer({
    shape: one(keys(SHAPES).filter((s) => s !== "word" && s !== "drawing")), at: one(keys(PLACES)), motion: one(keys(MOTIONS)), when: one(["start", "land", "land", "during"] as const), lie, color, shade, glow: Math.random() < 0.5,
    count: alone ? 1 : 6 + Math.floor(Math.random() * 30), size: alone ? 2 + Math.random() * 2 : 0.3 + Math.random() * 1.2, spread: 0.8 + Math.random() * 3.4, height: Math.random() * 3, delay: Math.random() < 0.6 ? 0 : 0.3, time: 0.5 + Math.random() * 1.3, spin: Math.random() < 0.5 ? 0 : Math.random() * 2 - 1,
  });
}

function LookPanel({ t, set }: { t: Made; set: (look: Look) => void }) {
  const { layers, world } = t.look;
  const [at, setAt] = useState(0);
  const i = Math.min(at, layers.length - 1);
  const l = layers[i];
  const write = (next: Layer[], mark = world?.mark ?? -1) => set({ layers: next, world: world && { ...world, mark: mark < next.length ? mark : -1 } });
  const change = (over: Partial<Layer>) => write(layers.map((x, n) => (n === i ? { ...x, ...over } : x)));
  const add = (x: Layer) => {
    write([...layers, x]);
    setAt(layers.length);
  };
  const move = (by: number) => {
    const next = [...layers];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    const mark = world?.mark ?? -1;
    write(next, mark === i ? i + by : mark === i + by ? i : mark);
    setAt(i + by);
  };
  const full = layers.length >= MAX_LAYERS;
  return (
    <>
      <p className="text-sm text-slate-300">Stack up to {MAX_LAYERS} layers in any order. Looks are free: they never change the price or the rules.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {layers.map((x, n) => (
          <button key={n} type="button" aria-pressed={n === i} aria-label={`Layer ${n + 1}, ${SHAPES[x.shape]}`} onClick={() => setAt(n)}
            className={`h-16 w-16 rounded-md bg-[#2a2f42] p-1.5 ring-1 ring-white/10 hover:bg-[#353b52] ${FOCUS}`} style={n === i ? { boxShadow: `inset 0 0 0 2px ${TEAL}` } : undefined}>
            <Picture of={x} className="h-full w-full" />
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={SMALL} disabled={full} onClick={() => add(layer())}>Add a layer</button>
        <button type="button" className={SMALL} disabled={full} onClick={() => add(randomLayer())}>Add a random one</button>
        {l && <button type="button" className={SMALL} disabled={full} onClick={() => add({ ...l })}>Copy</button>}
        {l && <button type="button" className={SMALL} disabled={i === 0} onClick={() => move(-1)}>Move back</button>}
        {l && <button type="button" className={SMALL} disabled={i === layers.length - 1} onClick={() => move(1)}>Move forward</button>}
        {l && <button type="button" className={SMALL} onClick={() => { const mark = world?.mark ?? -1; write(layers.filter((_, n) => n !== i), mark === i ? -1 : mark > i ? mark - 1 : mark); }}>Remove</button>}
      </div>
      {l && (
        <>
          <H>Shape</H>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-9">
            {keys(SHAPES).map((s: Shape) => (
              <button key={s} type="button" title={SHAPES[s]} aria-label={SHAPES[s]} aria-pressed={l.shape === s} onClick={() => change({ shape: s, ...(s === "word" && !l.word ? { word: "DOOM", count: 1, size: 2 } : {}), ...(s === "drawing" && !l.drawing ? { drawing: [], count: 1, size: 2.5 } : {}) })}
                className={`grid aspect-square place-items-center rounded-md bg-[#2a2f42] p-1 text-xs hover:bg-[#353b52] ${FOCUS}`} style={l.shape === s ? { boxShadow: `inset 0 0 0 2px ${TEAL}` } : undefined}>
                {s === "word" ? "Word" : s === "drawing" ? "Draw" : <Picture of={{ shape: s, color: l.color, shade: l.shade, glow: l.glow }} className="h-full w-full" />}
              </button>
            ))}
          </div>
          {l.shape === "word" && (
            <label className="mt-3 block text-sm text-slate-300">Any word, in any language
              <input className={`${FIELD} mt-1`} maxLength={MAX_WORD} value={l.word ?? ""} onChange={(e) => change({ word: e.target.value })} />
            </label>
          )}
          {l.shape === "drawing" && <div className="mt-3"><Pad value={l.drawing ?? []} color={l.color} onChange={(drawing) => change({ drawing })} /></div>}
          <H>Colours</H>
          <div className="flex flex-wrap items-center gap-4">
            <Swatch label="Main" value={l.color} onChange={(color) => change({ color })} />
            <Swatch label="Shade" value={l.shade} onChange={(shade) => change({ shade })} />
            <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" className="h-4 w-4 accent-[#35c9b4]" checked={l.glow} onChange={(e) => change({ glow: e.target.checked })} />No black outline</label>
          </div>
          <H>Movement</H>
          <div className="grid gap-3 sm:grid-cols-2">
            {t.then && <Pick label="In which step" from={{ 0: "Every step", ...Object.fromEntries(stages(t).map((_, n) => [n + 1, `Step ${n + 1}`])) } as Record<string, string>} value={String(l.step ?? 0)} onChange={(v) => change({ step: Number(v) || undefined })} />}
            <Pick label="When" from={MOMENTS} value={l.when} onChange={(when) => change({ when })} />
            <Pick label="Where" from={PLACES} value={l.at} onChange={(v) => change({ at: v })} />
            <Pick label="How it moves" from={MOTIONS} value={l.motion} onChange={(motion) => change({ motion })} />
            <Pick label="Which way it faces" from={LIES} value={l.lie} onChange={(lie) => change({ lie })} />
            {keys(DIALS).map((k) => <Slider key={k} label={DIALS[k][0]} unit={DIALS[k][1]} value={l[k]} min={RANGE[k][0]} max={RANGE[k][1]} step={RANGE[k][2]} onChange={(n) => change({ [k]: n })} />)}
          </div>
        </>
      )}
      <H>Your own world</H>
      <label className="flex items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" className="h-4 w-4 accent-[#35c9b4]" checked={!!world} onChange={(e) => set({ layers, world: e.target.checked ? { sky: "#1a0d2e", glow: "#c22f52", floor: "#120a1e", mark: layers.length ? 0 : -1 } : null })} />
        Swallow the sky and the ground while it is active, like a domain
      </label>
      {world && (
        <div className="mt-3 flex flex-wrap items-end gap-4">
          {([["sky", "Sky"], ["glow", "Horizon"], ["floor", "Ground"]] as const).map(([k, label]) => <Swatch key={k} label={label} value={world[k]} onChange={(v) => set({ layers, world: { ...world, [k]: v } })} />)}
          <label className="text-sm text-slate-300">Drawn across the sky
            <select className={`${FIELD} mt-1`} value={world.mark} onChange={(e) => set({ layers, world: { ...world, mark: Number(e.target.value) } })}>
              <option value={-1}>Nothing</option>
              {layers.map((x, n) => <option key={n} value={n}>Layer {n + 1}: {SHAPES[x.shape]}</option>)}
            </select>
          </label>
        </div>
      )}
    </>
  );
}

function LinesPanel({ t, set, play }: { t: Made; set: (over: Partial<Made["lines"]>) => void; play: (kind: "cast" | "finish") => void }) {
  return (
    <>
      <p className="text-sm text-slate-300">The fight stops, the camera cuts to your face, and your opponent reads this. Leave a line empty to go without.</p>
      {([["cast", "When you use it", "Once a round, the first time"], ["finish", "When you win a round", "After the last hit, in slow motion"]] as const).map(([k, title, hint]) => (
        <div key={k} className="mt-6">
          <H hint={hint}>{title}</H>
          <textarea aria-label={title} rows={2} maxLength={MAX_LINE} className={`${FIELD} resize-none`} value={t.lines[k]} onChange={(e) => set({ [k]: e.target.value.replace(/\n/g, " ") })} />
          <div className="mt-1 flex items-center justify-between text-sm text-slate-300">
            <span className="tabular-nums">{t.lines[k].length} of {MAX_LINE}</span>
            <button type="button" className={SMALL} disabled={!t.lines[k].trim()} onClick={() => play(k)}>Play it</button>
          </div>
        </div>
      ))}
      <H>How it is said</H>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {keys(VOICES).map((v) => <Tile key={v} on={t.lines.voice === v} title={VOICES[v]} onClick={() => set({ voice: v })} />)}
      </div>
    </>
  );
}

/** Everything that changes how the technique fights, and nothing else. */
const rulesOf = (t: Technique) => JSON.stringify([t.trigger, t.effects, t.reach, t.path, t.then, t.duration, t.vows, t.counter]);

function Trial({ t, legal }: { t: Made; legal: boolean }) {
  const [run, setRun] = useState<{ rules: string; done: number; won: number; failed?: boolean } | null>(null);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const rules = rulesOf(t);
  const now = run?.rules === rules ? run : null;
  const start = () => {
    worker.current?.terminate();
    const w = (worker.current = new Worker(new URL("./trial.worker.ts", import.meta.url)));
    setRun({ rules, done: 0, won: 0 });
    w.onmessage = (e: MessageEvent<{ done: number; won: number }>) => setRun({ rules, ...e.data });
    w.onerror = () => setRun({ rules, done: 0, won: 0, failed: true });
    w.postMessage({ ...t, look: undefined, lines: undefined });
  };
  const rate = now && now.done ? now.won / now.done : 0;
  const over = now?.done === TRIAL_FIGHTS;
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <button type="button" className={SMALL} disabled={!legal || (!!now && !over && !now.failed)} onClick={start}>Test it in {TRIAL_FIGHTS} bot fights</button>
      <span role="status">
        {now?.failed ? "The test could not start in this browser"
          : now && !over ? `${now.done} of ${TRIAL_FIGHTS} fights`
          : over && (rate > TOO_STRONG ? <span className="text-[#ffb86b]">Won {Math.round(rate * 100)}%. Too strong for ranked play later. Friendly fights are fine</span>
            : rate < WEAK ? <span className="text-[#ffb86b]">Won {Math.round(rate * 100)}%. On the weak side</span>
            : <span className="text-[#7be3d3]">Won {Math.round(rate * 100)}%. Fair</span>)}
      </span>
    </div>
  );
}

function Stage({ game }: { game: GameController }) {
  const view = useSyncExternalStore(game.subscribe, game.getView);
  const drag = useRef<[number, number] | null>(null);
  return (
    <div
      className="relative h-full w-full cursor-grab touch-none overflow-hidden bg-[#171a26]"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = [e.clientX, e.clientY];
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        game.orbit((e.clientX - drag.current[0]) * 0.007, (e.clientY - drag.current[1]) * 0.005);
        drag.current = [e.clientX, e.clientY];
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <Canvas flat shadows camera={{ position: [0, 3, 14], fov: 42, near: 0.3, far: 400 }} dpr={[0.75, 1.25]}>
        <Suspense fallback={null}><Scene game={game} /></Suspense>
      </Canvas>
      {view.scene ? <CloseUp scene={view.scene} skip={false} /> : <p className="pointer-events-none absolute bottom-3 left-4 text-sm font-semibold text-white [text-shadow:0_1px_3px_#000]">Plays over and over. Drag to look around</p>}
    </div>
  );
}

/** Taking over another technique leaves nothing of the old one behind. */
const ALONE: Partial<Made> = { then: undefined, path: undefined, domain: undefined, film: undefined, cuts: undefined };
const TABS = [["rules", "Rules"], ["look", "Look"], ["lines", "Lines"]] as const;

export default function Creator({ from, who, onClose, onFight }: { from: Made | null; who: FighterId; onClose: () => void; onFight: (t: Made) => void }) {
  const [t, setT] = useState<Made>(() => from ?? blank());
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("rules");
  const [note, setNote] = useState("");
  const [code, setCode] = useState("");
  const [game] = useState(() => {
    const g = new GameController({ map: "lookout", who: [who, who === "rewind" ? "quill" : "rewind"], mine: "", theirs: "", style: "dummy" }, 1, [t, null]);
    g.rehearse(t);
    return g;
  });
  const saved = useRef(JSON.stringify(t));
  useEffect(() => {
    // Waits for the slider to rest before starting over.
    const id = setTimeout(() => stages(t).every((x) => x.effects.length) && game.rehearse(t), 250);
    return () => clearTimeout(id);
  }, [game, t]);
  const set = (over: Partial<Made>) => {
    setNote("");
    setT((x) => {
      const next = { ...x, ...over };
      return next.effects.length ? finish({ ...next, vows: next.vows.filter((v) => !vowProblem(next, v)) }) : { ...next, rule: "", beat: "" };
    });
  };
  const problems = validate(t);
  const named = nameProblem(t.name);
  const ready = problems.length === 0 && !named;
  const price = stages(t).some((x) => x.effects.length) ? buildPrice(t) : 0;
  const keep = () => {
    const x = { ...t, name: t.name.trim() };
    saved.current = JSON.stringify(t);
    setNote(library.save(x) ? "Saved in this browser" : "This browser would not save it. Copy the code below to keep it");
    return x;
  };
  const leave = () => {
    if (JSON.stringify(t) === saved.current || window.confirm("Leave without saving your changes?")) onClose();
  };
  return (
    <main className="flex h-dvh flex-col bg-[#12141c] font-sans text-white">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-3">
        <button type="button" className={SMALL} onClick={leave}>Back</button>
        <input aria-label="Name of the technique" placeholder="Name your technique" maxLength={MAX_NAME} value={t.name} onChange={(e) => set({ name: e.target.value })} className={`${FIELD} max-w-72 text-lg font-semibold`} />
        <input aria-label="Kind of power" placeholder="Fire, luck, paper…" maxLength={20} value={t.type} onChange={(e) => set({ type: e.target.value })} className={`${FIELD} max-w-44`} />
        <span className="text-sm text-[#ffb86b]" role="status">{t.name && named ? named : ""}</span>
        <span className="ml-auto text-sm text-slate-300" role="status">{note}</span>
        <button type="button" disabled={!ready} className={`${SECONDARY} disabled:opacity-40`} onClick={keep}>Save</button>
        <button type="button" disabled={!ready} className={`${PRIMARY} disabled:opacity-40`} onClick={() => onFight(keep())}>Fight with it</button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="flex min-h-0 flex-1 flex-col" aria-label="Preview">
          <div className="min-h-48 flex-1"><Stage game={game} /></div>
          <div className="space-y-2 border-t border-white/10 px-5 py-3">
            <div className="flex items-center gap-4">
              <div className="h-2.5 max-w-64 flex-1 overflow-hidden rounded-sm bg-white/10"><div className="h-full" style={{ width: `${Math.min(100, (price / BUDGET) * 100)}%`, background: price > BUDGET ? "#ff6a6a" : TEAL }} /></div>
              <span className="text-sm tabular-nums">Price {price} of {BUDGET}. Each use takes {t.effects.length ? energyCost(t) : 0} energy</span>
            </div>
            {problems.length > 0 && <p className="text-sm text-[#ffb86b]">Not legal yet: {problems.join("; ")}</p>}
            <p className="text-slate-100">{t.rule || "Pick an effect to begin."}</p>
            {t.beat && <p className="text-sm text-slate-300">How to beat it: {t.beat}</p>}
            <Trial t={t} legal={problems.length === 0} />
          </div>
        </section>
        <section className="flex min-h-0 flex-1 flex-col border-white/10 lg:max-w-xl lg:border-l" aria-label="Editor">
          <div className="flex gap-1 border-b border-white/10 px-5 pt-3" role="tablist">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-t-md px-4 py-2 font-semibold ${tab === id ? "bg-[#1d2130] text-[#35c9b4]" : "text-slate-300 hover:text-white"} ${FOCUS}`}>{label}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            {tab === "rules" && <Rules t={t} set={set} />}
            {tab === "look" && <LookPanel t={t} set={(look) => set({ look })} />}
            {tab === "lines" && <LinesPanel t={t} set={(over) => set({ lines: { ...t.lines, ...over } })} play={(k) => { game.rehearse(t); game.recite(k); }} />}
            <div className="mt-8 border-t border-white/10 pt-4">
              <H>Start from another, or share this one</H>
              <select className={FIELD} value="" onChange={(e) => { const x = library.find(e.target.value); if (x) set({ ...ALONE, ...structuredClone(x), id: t.id, name: t.name || `${x.name} II` }); }}>
                <option value="">Copy the pieces of…</option>
                {[...library.get().filter((x) => x.id !== t.id), ...READY].map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              <div className="mt-2 flex gap-2">
                <input aria-label="Technique code from a friend" placeholder="Paste a friend's code" className={FIELD} value={code} onChange={(e) => setCode(e.target.value)} />
                <button type="button" className={SMALL} disabled={!code.trim()} onClick={() => { const x = fromCode(code); if (x) set({ ...ALONE, ...x, id: newId() }); setCode(""); setNote(x ? `Loaded ${x.name}` : "That code doesn't work"); }}>Load</button>
                <button type="button" className={`${SMALL} whitespace-nowrap`} onClick={() => navigator.clipboard.writeText(toCode(t)).then(() => setNote("Code copied"), () => setCode(toCode(t)))}>Copy my code</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
