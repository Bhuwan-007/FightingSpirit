"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BOT_STYLES } from "@/game/bot";
import { CURSE_GRADES, CURSES, ofGrade } from "@/game/curses";
import { READY, type Made } from "@/game/custom";
import { FAIR, LEVELS, levelAt } from "@/game/progress";
import { warm } from "./bodies";
import { prepare } from "./cityStore";
import { GameController, type MapId, type Setup } from "./controller";
import Creator from "./Creator";
import { library } from "./library";
import { LevelBar } from "./Progress";
import { record } from "./record";
import { dressed, FIGHTER_IDS, FIGHTERS } from "./fighters";
import Hud, { PRIMARY } from "./Hud";
import Scene, { COLORS } from "./Scene";

const RANDOM = "random";
const MAPS: { id: Exclude<MapId, "city">; name: string; about: string }[] = [
  { id: "ward", name: "The Ward", about: "A sealed temple yard under a black veil, where curses are kept for training" },
  { id: "backstreet", name: "The Backstreet", about: "A shopping street under the railway, at night, in heavy rain" },
  { id: "lookout", name: "The Lookout", about: "A hilltop above the bay, just after rain" },
  { id: "observatory", name: "The Fallen Observatory", about: "A ruined rooftop at dusk" },
];

function start(setup: Setup) {
  const theirs = setup.theirs === RANDOM ? READY[Math.floor(Math.random() * READY.length)] : library.find(setup.theirs);
  return new GameController(setup, Math.floor(Math.random() * 2 ** 31), [library.find(setup.mine) ?? READY[0], theirs ?? READY[0]]);
}

function Match({ game, onRematch, onMenu }: { game: GameController; onRematch: () => void; onMenu: () => void }) {
  const [sharpness, setSharpness] = useState(1);
  const [aiming, setAiming] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const loose = useRef(false);
  const aim = () => {
    if (!game.freeCamera || document.pointerLockElement) return;
    // Browsers refuse for a second after Esc; the next click works. Some embedded pages never allow it,
    // and there the mouse steers without being captured.
    Promise.resolve(screen.current?.requestPointerLock()).catch((e: DOMException) => {
      if (e?.name !== "WrongDocumentError" && e?.name !== "NotSupportedError") return;
      loose.current = true;
      setAiming(true);
    });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Let menu buttons keep Space and Enter.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLButtonElement && e.code === "Space") return;
      if (game.key(e.code, e.type === "keydown", e.repeat)) e.preventDefault();
    };
    const onBlur = () => game.setPaused(true);
    // The browser frees the mouse when Esc is pressed, so that is also the pause key.
    const onLock = () => {
      const on = document.pointerLockElement === screen.current;
      setAiming(on);
      if (!on) game.setPaused(true);
    };
    const onMouse = (e: MouseEvent) => {
      if (!loose.current && document.pointerLockElement !== screen.current) return;
      const cap = (v: number) => Math.max(-120, Math.min(120, v)); // some browsers send a rare huge jump
      game.look(cap(e.movementX) * 0.0026, cap(e.movementY) * 0.002);
    };
    const freeMouse = game.subscribe(() => {
      const v = game.getView();
      if ((v.paused || v.phase === "matchEnd") && document.pointerLockElement) document.exitPointerLock();
    });
    document.addEventListener("pointerlockchange", onLock);
    window.addEventListener("mousemove", onMouse);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      freeMouse();
      document.removeEventListener("pointerlockchange", onLock);
      window.removeEventListener("mousemove", onMouse);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [game]);

  return (
    <div className="relative h-dvh select-none overflow-hidden bg-[#171a26]">
      <div
        ref={screen}
        className="absolute inset-0"
        onPointerDown={(e) => {
          if (game.freeCamera && !aiming) aim();
          else game.press(e.button === 2 ? "heavy" : "light");
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Canvas flat shadows camera={{ position: [0, 3, 14], fov: 40, near: 0.3, far: 400 }} dpr={[0.75, 0.75 + 0.75 * sharpness]}>
          {/* Draws fewer pixels when the computer cannot keep up. */}
          <PerformanceMonitor factor={1} onChange={({ factor }) => setSharpness(factor)} />
          {/* Loading must stay in here: a canvas that suspends loses its drawing context. */}
          <Suspense fallback={null}>
            <Scene game={game} />
          </Suspense>
        </Canvas>
      </div>
      <Hud game={game} aiming={aiming} onResume={() => { game.setPaused(false); aim(); }} onRematch={onRematch} onMenu={onMenu} />
    </div>
  );
}

function Choice({ on, color, title, text, onClick }: {
  on: boolean;
  color: string;
  title: string;
  text?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="rounded-md bg-[#1d2130] p-3 text-left ring-1 ring-white/10 hover:bg-[#272c40] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      style={on ? { boxShadow: `inset 0 0 0 2px ${color}` } : undefined}
    >
      <span className="block font-semibold" style={on ? { color } : undefined}>{title}</span>
      {text && <span className="mt-1 block text-sm text-slate-300">{text}</span>}
    </button>
  );
}

function Menu({ setup, onChange, onStart, onCreate }: { setup: Setup; onChange: (s: Setup) => void; onStart: () => void; onCreate: (t: Made | null) => void }) {
  const mine = useSyncExternalStore(library.subscribe, library.get, library.getServer);
  const { points, beaten } = useSyncExternalStore(record.subscribe, record.get, record.getServer);
  const level = levelAt(points);
  const mode = setup.map === "city" ? "city" : setup.curse ? "curse" : setup.style === "dummy" ? "training" : "bot";
  /** Where a fight that is not in the city or the Ward takes place. */
  const arena: MapId = setup.map === "city" || setup.curse ? "backstreet" : setup.map;
  return (
    <main className="min-h-dvh bg-[#12141c] px-5 py-10 font-sans text-white">
      <div className="mx-auto max-w-4xl">
        <section className="rounded-lg bg-[#1b1a2b] p-5 ring-1 ring-[#a78bff]/30" aria-label="Your cursed energy">
          <LevelBar points={points} />
        </section>

        <h1 className="mt-9 text-3xl font-semibold">What do you want to fight?</h1>
        <p className="mt-2 text-slate-300">You need a keyboard, and a mouse helps.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Choice on={mode === "city"} color="#a78bff" title="The cursed city" text="370 metres of streets, a river, a shrine on a hill and about 150 buildings you can walk into. Hundreds of curses roam, hunt you, and come back" onClick={() => onChange({ ...setup, map: "city" })} />
          <Choice on={mode === "curse"} color="#a78bff" title="Curses" text="The training ground: one round against a curse of the grade you choose" onClick={() => onChange({ ...setup, curse: setup.curse ?? "fret", map: "ward" })} />
          <Choice on={mode === "bot"} color="#a78bff" title="A bot" text="Best of three against another fighter as far along as you" onClick={() => onChange({ ...setup, curse: null, map: arena, style: setup.style === "dummy" ? "patient" : setup.style })} />
          <Choice on={mode === "training"} color="#a78bff" title="Free practice" text="A partner who stands still, with everything unlocked" onClick={() => onChange({ ...setup, curse: null, map: arena, style: "dummy" })} />
        </div>
        {mode === "city" && (
          <ul className="mt-6 max-w-2xl list-disc space-y-1.5 pl-5 text-slate-200">
            <li><b>Where they live:</b> small ones in the streets, shops and alleys. The strong ones in haunted places all over the city, such as hospitals, stations, the theatre and the shrine on the hill, but never the same ones in the same place twice.</li>
            <li><b>Signs:</b> dying lamps, black roots on the walls and darker air mean something strong is near.</li>
            <li><b>Being hunted:</b> Grade 1 and special grade curses run after you, through doors too. A sprint is faster than they are: get far enough away and they give up.</li>
            <li><b>Quietly:</b> with X you walk, and they notice you only from half as far.</li>
            <li><b>Points</b> count the moment a curse is gone, so you can leave whenever you like. Out of danger your health comes back.</li>
          </ul>
        )}
        {mode === "curse" && CURSE_GRADES.map((g) => (
          <section key={g.grade} className="mt-6">
            <h2 className="font-semibold">{g.name} <span className="font-normal text-slate-300">{g.about}. {level >= FAIR[g.grade] ? "" : `A fair fight from ${LEVELS[FAIR[g.grade]].name}.`}</span></h2>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {ofGrade(g.grade).map((id) => {
                const c = CURSES[id];
                const n = beaten[id] ?? 0;
                return (
                  <Choice key={id} on={setup.curse === id} color="#ff8d99" title={`${c.name}${n ? `, exorcised ${n === 1 ? "once" : `${n} times`}` : ""}`} text={`${c.born}. ${c.tip}`}
                    onClick={() => onChange({ ...setup, curse: id })} />
                );
              })}
            </div>
          </section>
        ))}
        {mode !== "training" && (
          <label className="mt-6 flex w-fit cursor-pointer items-center gap-3 text-slate-200">
            <input type="checkbox" className="size-5 accent-[#a78bff]" checked={!!setup.practice} onChange={(e) => onChange({ ...setup, practice: e.target.checked })} />
            Unlock everything this time, and earn no points
          </label>
        )}

        <h2 className="mt-9 text-xl font-semibold">Your fighter</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {FIGHTER_IDS.map((id) => (
            <Choice key={id} on={setup.who[0] === id} color={COLORS[0]} title={FIGHTERS[id].name} text={FIGHTERS[id].about}
              onClick={() => onChange({ ...setup, who: [id, setup.who[1]] })} />
          ))}
        </div>
        {FIGHTERS[setup.who[0]] && (dressed(setup.who[0]).outfits?.length ?? 0) > 1 && (
          <>
            <h3 className="mt-5 font-semibold">{FIGHTERS[setup.who[0]].name} wears</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              {dressed(setup.who[0]).outfits!.map((o, i) => (
                <Choice key={o.id} on={(setup.outfits?.[0] ?? dressed(setup.who[0]).outfits![0].id) === o.id} color={COLORS[0]} title={o.name} text={i === 0 ? "Default" : undefined}
                  onClick={() => onChange({ ...setup, outfits: [o.id, setup.outfits?.[1]] })} />
              ))}
            </div>
          </>
        )}
        <p className="mt-3 text-sm text-slate-300">Fighters move and look different. Speed, reach and damage are the same for all.</p>

        <h2 className="mt-9 text-xl font-semibold">Your technique</h2>
        {level === 0 && mode !== "training" && !setup.practice && <p className="mt-2 text-slate-300">It opens at the level {LEVELS[1].name}, about five matches from the start. Until then you can design it and try it in free practice.</p>}
        <button type="button" className={`${PRIMARY} mt-3`} onClick={() => onCreate(null)}>Create your own technique</button>
        {mine.length > 0 && (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {mine.map((t) => (
              <li key={t.id} className="flex flex-col gap-1.5">
                <Choice on={setup.mine === t.id} color={COLORS[0]} title={t.name} text={t.rule} onClick={() => onChange({ ...setup, mine: t.id })} />
                <span className="flex gap-2 text-sm">
                  <button type="button" className="rounded px-2 py-1 text-slate-300 hover:bg-white/10 hover:text-white" onClick={() => onCreate(t)}>Edit</button>
                  <button type="button" className="rounded px-2 py-1 text-slate-300 hover:bg-white/10 hover:text-white" onClick={() => { if (window.confirm(`Delete ${t.name}? This can't be undone.`)) library.remove(t.id); }}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <h3 className="mt-6 font-semibold">Ready-made</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {READY.map((t) => (
            <Choice key={t.id} on={setup.mine === t.id} color={COLORS[0]} title={t.name} text={t.rule}
              onClick={() => onChange({ ...setup, mine: t.id })} />
          ))}
        </div>

        {mode !== "city" && <h2 className="mt-9 text-xl font-semibold">The map</h2>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {mode !== "city" && MAPS.map((m) => (
            <Choice key={m.id} on={setup.map === m.id} color="#7cc4ee" title={m.name} text={m.about}
              onClick={() => onChange({ ...setup, map: m.id })} />
          ))}
        </div>

        {(mode === "bot" || mode === "training") && <>
        <h2 className="mt-9 text-xl font-semibold">{mode === "bot" ? "The bot" : "Your partner"} fights as</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {FIGHTER_IDS.map((id) => (
            <Choice key={id} on={setup.who[1] === id} color={COLORS[1]} title={FIGHTERS[id].name}
              onClick={() => onChange({ ...setup, who: [setup.who[0], id] })} />
          ))}
        </div>
        </>}
        {mode === "bot" && <>
        <h2 className="mt-9 text-xl font-semibold">The bot uses</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[{ id: RANDOM, name: "Random" }, ...[...mine, ...READY].map((t) => ({ id: t.id, name: t.name }))].map((t) => (
            <Choice key={t.id} on={setup.theirs === t.id} color={COLORS[1]} title={t.name}
              onClick={() => onChange({ ...setup, theirs: t.id })} />
          ))}
        </div>
        <h2 className="mt-9 text-xl font-semibold">The bot plays</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {BOT_STYLES.map((b) => (
            <Choice key={b.id} on={setup.style === b.id} color={COLORS[1]} title={b.name} text={b.about}
              onClick={() => onChange({ ...setup, style: b.id })} />
          ))}
        </div>

        </>}

        <div className="sticky bottom-0 -mx-5 mt-9 flex flex-wrap items-center gap-6 bg-[#12141c]/95 px-5 py-4">
          <button className={PRIMARY} onClick={onStart}>{mode === "city" ? "Enter the city" : "Start fight"}</button>
          <p className="text-sm text-slate-300">
            WASD move · Hold Shift: sprint · X: walk · C: jump, climb the terrace, or run up a wall · Mouse or arrow keys: camera · Left click or J: light · Right click or K: heavy · Space: dodge, dive or chase · F: parry · E or L: technique · Hold V: focus · R: domain · Q: lock on
          </p>
        </div>
        <h2 className="mt-9 text-xl font-semibold">Cursed energy</h2>
        <ul className="mt-3 max-w-2xl list-disc space-y-1.5 pl-5 text-slate-200">
          <li><b>Control:</b> in every match you start low. Hits, parries, slipping through attacks and well-timed blows teach it, up to the ceiling of your level.</li>
          <li><b>Levels:</b> matches earn points, and points raise your level for good. Nothing takes them away. Parries, dodges through attacks and Black Impacts earn extra, and so do stronger opponents.</li>
          <li><b>Focus:</b> hold V to stand still and gather energy. It teaches control too, but only up to Refined.</li>
          <li><b>Mastery:</b> the more control, the stronger, longer and cheaper your technique.</li>
          <li><b>Steps:</b> some techniques go on after the first strike: if it hits, if they dodge, if they come close, or when you press E again. A hit on the owner between two steps breaks the chain.</li>
          <li><b>Drawn paths:</b> some attacks fly along a line their maker drew. The ground it will cross lights up first, so step out of it or put a pillar in the way.</li>
          <li><b>Black Impact:</b> press heavy, then press it once more just before it lands.</li>
          <li><b>Domain:</b> at full mastery some techniques can open one with R, and special grade curses have their own. Nothing in it can be dodged. Beat it by hitting its owner, by holding V as a shell, or with a domain of your own.</li>
          <li><b>Domain clash:</b> answer a hand sign, or a domain that is already open, with R. For 8 seconds neither rule holds. Your level, the energy you have left and every clean hit push the border your way. At the end one place swallows the other, or both break.</li>
        </ul>
        <h2 className="mt-9 text-xl font-semibold">New moves</h2>
        <ul className="mt-3 max-w-2xl list-disc space-y-1.5 pl-5 text-slate-200">
          <li><b>Launcher:</b> light, then heavy. It sends them up.</li>
          <li><b>Air combo:</b> light three times while they are in the air. The third spikes them into the ground.</li>
          <li><b>Blast:</b> heavy in the air knocks them far away.</li>
          <li><b>Chase:</b> Space while they are flying back.</li>
          <li><b>Parry:</b> F just before a hit lands. It leaves them wide open, and it is the only answer to a chase.</li>
        </ul>
        <p className="mt-4 max-w-2xl text-sm text-slate-300">
          Heavy attacks push through light ones. Dodging beats heavy attacks. Light attacks catch a dodge as it ends. Pillars and urns block attacks until they break, and being knocked into one, or off the terrace, hurts.
        </p>
      </div>
    </main>
  );
}

export default function ArenaGame() {
  const [setup, setSetup] = useState<Setup>({ curse: "fret", map: "city", who: ["quill", "rewind"], mine: "dismantle", theirs: RANDOM, style: "patient" });
  const [making, setMaking] = useState<{ from: Made | null } | null>(null);
  const [match, setMatch] = useState<{ id: number; game: GameController } | null>(null);
  useEffect(() => { warm(); void prepare(); }, []);
  const play = (now = setup) => setMatch((m) => ({ id: (m?.id ?? 0) + 1, game: start(now) }));
  if (making) {
    return (
      <Creator from={making.from} who={setup.who[0]} onClose={() => setMaking(null)} onFight={(t) => {
        const next = { ...setup, mine: t.id };
        setSetup(next);
        setMaking(null);
        play(next);
      }} />
    );
  }
  if (!match) return <Menu setup={setup} onChange={setSetup} onStart={() => play()} onCreate={(from) => setMaking({ from })} />;
  return <Match key={match.id} game={match.game} onRematch={() => play()} onMenu={() => setMatch(null)} />;
}
