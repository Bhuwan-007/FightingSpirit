"use client";

import { CityMap } from "./CityMap";
import { useSyncExternalStore } from "react";
import type { Side } from "@/game/sim";
import { GRADES, growthOf } from "@/game/techniques";
import type { FighterView, GameController, View } from "./controller";
import { Earned } from "./Progress";
import { COLORS } from "./Scene";

/** Slow, repeatable noise for a scrambled HUD. Changes 3 times a second, so it never strobes. */
const noise = (tick: number, salt: number) => {
  const n = Math.sin(Math.floor(tick / 20) * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

function Bar({ value, color, flip, height }: { value: number; color: string; flip: boolean; height: string }) {
  return (
    <div className={`${height} w-full overflow-hidden rounded-sm bg-[#14234a]/75 ring-2 ring-[#14234a]`}>
      <div
        className={`h-full transition-[width] duration-150 ${flip ? "ml-auto" : ""}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }}
      />
    </div>
  );
}

function progress(f: FighterView, foe: FighterView): string {
  const t = f.technique;
  if (!t) return "";
  if (f.shut) return `Opens for good at the level ${f.shut}`;
  if (f.grade === 0) return `Locked: control ${Math.floor(f.control)} of ${GRADES[1].from}`;
  if (f.coming > 0) return `Lands in ${f.coming.toFixed(1)}s`;
  if (f.next) {
    const at = `Step ${f.next.step} of ${f.next.of}`;
    const time = `${f.next.left.toFixed(1)}s`;
    return f.next.armed ? `${at} in ${time}` : `${at}: ${{ dodge: "waits for a dodge", near: "waits within 3 m", again: "E goes on", always: "", hit: "", miss: "" }[f.next.when]}, ${time}`;
  }
  if (f.active > 0) return `Active, ${f.active.toFixed(1)}s left`;
  if (f.cooldown > 0) return `Ready again in ${Math.ceil(f.cooldown)}s`;
  if (f.energy < f.cost) return `Needs ${f.cost} energy`;
  if (t.trigger === "hits") return `Hits in a row: ${Math.min(3, f.chain)} of 3`;
  if (t.trigger === "repeat") return foe.lastMove ? `Repeats seen: ${foe.lastMove}, ${foe.repeats} of 3` : "Watching for repeats";
  if (t.trigger === "dodge") return "Waiting for a dodge";
  if (t.trigger === "last") return f.hp < 30 ? "Used this round" : "Waits until below 30 health";
  if (!f.ready) return "Used this round";
  return "Ready";
}

function FighterPanel({ view, side, scrambled }: { view: View; side: Side; scrambled: boolean }) {
  const f = view.fighters[side];
  const right = side === 1;
  const hp = scrambled ? noise(view.tick, side + 1) * 100 : f.hp;
  const energy = scrambled ? noise(view.tick, side + 5) * 100 : f.energy;
  return (
    <div className={`min-w-0 flex-1 ${right ? "text-right" : ""}`}>
      <div className={`mb-1 flex items-baseline gap-3 ${right ? "flex-row-reverse" : ""}`}>
        <span className="text-2xl font-black italic" style={{ color: COLORS[side] }}>{right ? view.foe : "You"}</span>
        {right && view.foeGrade && <span className="text-base font-bold text-white">{view.foeGrade}</span>}
        <span className="text-xl font-black italic tabular-nums text-white">{scrambled ? "??" : Math.ceil(f.life)}</span>
        {f.shield > 0 && <span className="text-base font-bold text-[#9fd8ff]">+{Math.ceil(f.shield)} shield</span>}
        {view.goal > 1 && <span className="text-base text-white" aria-label={`${f.wins} rounds won`}>
          {[0, 1].map((i) => (i < f.wins ? "◆" : "◇")).join(" ")}
        </span>}
      </div>
      <Bar value={hp} color={COLORS[side]} flip={right} height="h-4" />
      {(!right || !view.foeGrade || f.technique) && <div className="mt-1.5"><Bar value={energy} color="#e8d36a" flip={right} height="h-1.5" /></div>}
      {!(right && view.foeGrade) && <Control f={f} right={right} />}
    </div>
  );
}

/** How far control over cursed energy has come, with a mark at each grade. */
function Control({ f, right }: { f: FighterView; right: boolean }) {
  return (
    <div className={`mt-1.5 flex items-center gap-2 ${right ? "flex-row-reverse" : ""}`} aria-label={`Control ${Math.floor(f.control)} of 100, ${GRADES[f.grade].name}`}>
      <div className="relative h-1.5 w-full max-w-64 bg-black/70 ring-1 ring-white/25">
        <div className={`h-full bg-[#b7a6ff] transition-[width] duration-150 ${right ? "ml-auto" : ""}`} style={{ width: `${f.control}%`, boxShadow: f.grade === 3 ? "0 0 12px 2px #7a5cff" : undefined }} />
        {/* Beyond this the level does not reach yet. */}
        {f.cap < 100 && <div className="absolute inset-y-0 bg-[repeating-linear-gradient(115deg,rgba(255,255,255,.28)_0_2px,transparent_2px_6px)]" style={right ? { left: 0, right: `${f.cap}%` } : { right: 0, left: `${f.cap}%` }} />}
        {GRADES.slice(1, 3).map((g) => <span key={g.name} className="absolute inset-y-[-2px] w-0.5 bg-white" style={right ? { right: `${g.from}%` } : { left: `${g.from}%` }} />)}
      </div>
      <span className="text-sm font-bold text-[#d9d0ff]">{f.focusing ? "Focusing" : GRADES[f.grade].name}</span>
    </div>
  );
}

function TechCard({ view, side, scrambled }: { view: View; side: Side; scrambled: boolean }) {
  const f = view.fighters[side];
  const t = f.technique;
  if (!t) return null;
  const mine = side === 0;
  if (!mine && view.foeGrade) return null;
  return (
    <div className="w-64 rounded-md bg-[#14234a]/80 p-2.5 text-sm [text-shadow:none]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold" style={{ color: COLORS[side] }}>{t.name}</span>
        {mine && (t.trigger === "press" || t.trigger === "charge") && <kbd className="rounded bg-white/15 px-1.5 text-xs">E</kbd>}
      </div>
      <p className="mt-1 text-slate-300">{mine ? (f.shut ? "For now your energy goes into your fists: the more control, the harder they hit." : f.grade === 0 ? "Fight well, or hold V to focus, until you control your energy." : f.grade < 3 ? t.rule : growthOf(t)) : t.beat}</p>
      {mine && t.domain && f.grade === 3 && (
        <p className="mt-1.5 font-semibold text-[#ff8d99]">
          <kbd className="mr-1.5 rounded bg-white/15 px-1.5 text-xs text-white">R</kbd>
          {f.canOpen ? t.domain.name : f.opened ? "Domain used this round" : "Domain needs 80 energy"}
        </p>
      )}
      <p className="mt-1.5 tabular-nums text-slate-100">{scrambled ? "?????" : progress(f, view.fighters[mine ? 1 : 0])}</p>
    </div>
  );
}

const VOICE = {
  calm: "font-serif text-[clamp(1.4rem,4.2cqw,3.2rem)] font-semibold italic",
  shout: "text-[clamp(1.6rem,6cqw,4.8rem)] font-black italic uppercase",
  whisper: "font-serif text-[clamp(1.25rem,3.4cqw,2.5rem)] font-light italic tracking-[0.12em] text-white/85",
  cold: "text-[clamp(1.25rem,3.8cqw,3rem)] font-light uppercase tracking-[0.22em]",
};

/** A fighter speaks: black bars, their line letter by letter, nothing else. */
export function CloseUp({ scene, skip = true }: { scene: NonNullable<View["scene"]>; skip?: boolean }) {
  const said = Math.max(0, scene.said);
  return (
    <div className="@container pointer-events-none absolute inset-0 flex flex-col justify-between text-white">
      <div className="h-[11%] bg-black" />
      <div className="relative flex min-h-[24%] flex-col items-center justify-end bg-gradient-to-t from-black via-black/90 to-transparent px-8 pb-[4%] pt-10 text-center">
        {scene.title && <p className="mb-1 text-[clamp(0.95rem,1.8cqw,1.25rem)] font-bold" style={{ color: COLORS[scene.side] }}>{scene.title}</p>}
        <p className={`max-w-5xl text-balance leading-tight ${VOICE[scene.voice]}`}>
          <span className="sr-only">{scene.line}</span>
          <span aria-hidden>{scene.line.slice(0, said)}<span className="opacity-0">{scene.line.slice(said)}</span></span>
        </p>
        {skip && <p className="absolute bottom-3 right-5 text-sm text-white/60">Space to skip</p>}
      </div>
    </div>
  );
}

/** A filmed technique: black bars, and its name when the brush goes up. */
function Film({ film }: { film: NonNullable<View["film"]> }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between text-white">
      <div className="h-[10%] bg-black" />
      <div className="relative h-[10%] bg-black">
        {film.title && <p className="absolute bottom-full left-[6%] mb-[2%] font-serif text-[clamp(2rem,6vw,5.5rem)] font-semibold italic leading-none [text-shadow:0_2px_18px_rgba(0,0,0,.8)]">{film.title}{film.rule && <span className="mt-[0.5em] block font-sans text-[0.32em] font-normal not-italic">{film.rule}</span>}</p>}
        <p className="absolute bottom-3 right-5 text-sm text-white/60">Space to skip</p>
      </div>
    </div>
  );
}

/** Two domains, one ground: how much of it is whose. */
function Clash({ clash }: { clash: NonNullable<View["clash"]> }) {
  return (
    <div className="absolute inset-x-0 top-[17%] mx-auto w-full max-w-2xl px-6" role="group" aria-label={`Domain clash. Your chance is ${clash.odds} percent`}>
      <div className="flex items-baseline justify-between gap-4 font-serif text-2xl font-semibold italic">
        <span className="min-w-0 flex-1" style={{ color: COLORS[0] }}>{clash.names[0]}</span>
        <span className="font-sans text-3xl font-black tabular-nums">{clash.left.toFixed(1)}</span>
        <span className="min-w-0 flex-1 text-right" style={{ color: COLORS[1] }}>{clash.names[1]}</span>
      </div>
      <div className="mt-1.5 flex h-3 overflow-hidden rounded-sm ring-2 ring-[#14234a]" style={{ background: COLORS[1] }}>
        <div className="h-full border-r-4 border-white transition-[width] duration-200" style={{ width: `${clash.odds}%`, background: COLORS[0] }} />
      </div>
      <p className="mt-1.5 text-center text-base font-semibold tabular-nums">Your chance {clash.odds}%. Hits push the border, and so does energy</p>
    </div>
  );
}

const PROMPTS = {
  juggle: ["Light", "Leap up and hit them. Heavy blasts them away"],
  chase: ["Space", "Chase"],
  parry: ["F", "Parry the chase"],
};

export default function Hud({ game, aiming, onResume, onRematch, onMenu }: {
  game: GameController;
  /** the mouse is steering the camera */
  aiming: boolean;
  onResume: () => void;
  onRematch: () => void;
  onMenu: () => void;
}) {
  const view = useSyncExternalStore(game.subscribe, game.getView);
  const [me] = view.fighters;
  const scrambled = me.scrambled;
  const over = view.phase === "matchEnd";
  const won = view.fighters[0].wins > view.fighters[1].wins;
  if (view.film && !view.paused) return <Film film={view.film} />;
  if (view.scene && !view.paused) return <CloseUp scene={view.scene} />;
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 font-sans text-white [text-shadow:0_2px_0_#14234a,0_-1px_0_#14234a,1px_0_0_#14234a,-1px_0_0_#14234a,0_3px_8px_rgba(20,35,74,.45)]">
      <div className="mx-auto flex w-full max-w-5xl items-start gap-6">
        <FighterPanel view={view} side={0} scrambled={scrambled} />
        <div className="w-20 text-center">
          {!view.city && <div className="text-5xl font-black italic tabular-nums">{scrambled ? "??" : view.clock}</div>}
          {view.goal > 1 && <div className="text-sm font-bold text-white">Round {view.round}</div>}
        </div>
        {!view.city || view.city.near || view.domain ? <FighterPanel view={view} side={1} scrambled={scrambled} /> : <div className="flex-1" />}
      </div>
      {view.city && (
        <div className="absolute left-5 top-28 text-left">
          <p className="font-serif text-2xl font-semibold italic text-[#e4dcff]">{view.city.place}</p>
          <p className="text-base font-semibold tabular-nums">{view.city.beaten} exorcised{view.city.points > 0 && <> · +{view.city.points}</>} · {view.city.level}</p>
          {view.city.hunters > 0 && <p className="mt-1 text-base font-bold text-[#ff97a2]">{view.city.hunters === 1 ? "Something is after you" : `${view.city.hunters} are after you`}</p>}
        </div>
      )}

      {view.clash && view.phase === "fight" && <Clash clash={view.clash} />}
      {view.domain && !view.clash && view.phase === "fight" && (
        <div className="absolute inset-x-0 top-[13.5%] text-center">
          <p className="font-serif text-2xl font-semibold italic text-[#ff97a2]">{view.domain.name} <span className="tabular-nums text-white">{view.domain.left.toFixed(1)}</span></p>
          <p className="text-base font-semibold">{view.domain.side === 0 ? "Keep them from hitting you: enough hits break it" : view.domain.shell ? "Your shell holds while you have energy" : "Hit its owner to break it, or hold V to shield yourself with energy"}</p>
        </div>
      )}
      <div className={`pointer-events-none absolute inset-x-0 ${view.clash ? "top-[31%]" : "top-[21%]"} text-center`} role="status">
        {view.phase === "countdown" && !view.city && <p className="text-6xl font-black italic">{view.goal > 1 ? `Round ${view.round}` : view.foe}</p>}
        {view.phase === "roundEnd" && (
          <p className="text-6xl font-black italic">
            {view.city ? "You fall" : view.roundWinner === null ? "Draw, replay the round" : view.roundWinner === 0 ? (view.goal > 1 ? "You win the round" : "Exorcised") : `${view.foe} wins the round`}
          </p>
        )}
        {view.phase === "fight" && view.message && (
          <div key={view.message.id}>
            <p className="text-5xl font-black italic" style={{ color: view.message.side === null ? "#fff" : COLORS[view.message.side] }}>
              {view.message.text}
            </p>
            <p className="mt-1 text-lg font-bold text-white">{view.message.detail}</p>
          </div>
        )}
      </div>

      {view.fighters[1].string > 1 && (
        <p className="absolute left-6 top-[42%] text-5xl font-black italic tabular-nums" style={{ color: COLORS[0] }}>
          {view.fighters[1].string} <span className="text-2xl text-white">hits</span>
        </p>
      )}
      {view.foeAt && (
        <p className={`absolute top-1/2 text-3xl font-black italic ${view.foeAt === "left" ? "left-5" : "right-5"}`} style={{ color: COLORS[1] }}>
          {view.foeAt === "left" ? `◀ ${view.foe}` : `${view.foe} ▶`}
        </p>
      )}

      <div>
        {view.prompt && (
          <p className="mb-3 text-center text-xl font-black italic">
            <kbd className="mr-2 rounded bg-white px-2 py-0.5 font-sans text-[#14234a] [text-shadow:none]">{PROMPTS[view.prompt][0]}</kbd>
            {PROMPTS[view.prompt][1]}
          </p>
        )}
        <div className="mb-3 flex min-h-8 justify-center gap-2 text-sm">
          {me.banned && (
            <span className="rounded bg-[#c21f48] px-3 py-1 font-medium">Your {me.banned} costs 8 health</span>
          )}
          {!me.dodge && me.active > 0 && me.technique?.vows.includes("rooted") && (
            <span className="rounded bg-slate-700 px-3 py-1">Your vow: no dodging</span>
          )}
          {me.sealed && <span className="rounded bg-[#c21f48] px-3 py-1 font-medium">Your {me.sealed} is sealed</span>}
          {scrambled && <span className="rounded bg-slate-700 px-3 py-1">HUD scrambled</span>}
        </div>
        <div className="flex items-end justify-between gap-4">
          <TechCard view={view} side={0} scrambled={scrambled} />
          <p className="hidden pb-1 text-center text-sm font-semibold text-white lg:block">
            {game.freeCamera && !aiming && !view.paused && <span className="mb-1 block text-lg">Click to aim with the mouse</span>}
            WASD move · Shift sprint · C jump · Left click light · Right click heavy · Space dodge or chase · F parry · E technique · Hold V focus{me.technique?.domain && " · R domain"}
            {game.freeCamera && <> · Q {view.locked ? "unlock camera" : "lock on"}</>} · Esc pause
          </p>
          {view.city ? <CityMap game={game} /> : <TechCard view={view} side={1} scrambled={scrambled} />}
        </div>
      </div>

      {(view.paused || over) && (
        <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-black/60">
          <div className="max-h-[92dvh] w-96 overflow-y-auto rounded-lg [text-shadow:none] bg-[#1d2130] p-6 text-center ring-1 ring-white/15">
            <h2 className="text-2xl font-semibold">{view.city ? (over ? `${view.foe} was too much` : "Paused") : over ? (won ? (view.foeGrade ? `${view.foe} is gone` : "You win the match") : view.foeGrade ? `${view.foe} got away` : `${view.foe} wins the match`) : "Paused"}</h2>
            {view.city && over && <p className="mt-2 text-slate-200">You exorcised {view.city.beaten} {view.city.beaten === 1 ? "curse" : "curses"} and fell at {view.city.place}.</p>}
            {over && view.result && <Earned result={view.result} />}
            {over && !view.result && <p className="mt-2 text-sm text-slate-300">Practice earns no points.</p>}
            <div className="mt-5 flex flex-col gap-2">
              <button autoFocus className={PRIMARY} onClick={over ? onRematch : onResume}>
                {over ? (view.city ? "Go back in" : view.foeGrade ? "Fight it again" : "Rematch") : "Resume"}
              </button>
              <button className={SECONDARY} onClick={onMenu}>{view.city && !over ? "Leave the city" : "Back to the menu"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
export const PRIMARY = `rounded-md bg-[#35c9b4] px-5 py-2.5 font-semibold text-[#08201c] hover:bg-[#5bdcca] ${FOCUS}`;
export const SECONDARY = `rounded-md bg-white/10 px-5 py-2.5 hover:bg-white/20 ${FOCUS}`;
