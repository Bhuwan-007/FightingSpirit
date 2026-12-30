import { createBot, think, type Bot, type BotStyle } from "@/game/bot";
import {
  bannedMove, canChase, canDodge, canJuggle, castOf, createMatch, effectOf, isScrambled, NO_INPUT, sealedMove, step, techReady, TPS,
  type GameEvent, type Input, type Move, type Side, type State,
} from "@/game/sim";
import { READY, type Made } from "@/game/custom";
import type { Voice } from "@/game/look";
import { castDelay, energyCost, isAimed, type Technique } from "@/game/techniques";
import type { FighterId } from "./fighters";

export type MapId = "lookout" | "observatory";

export interface Setup {
  map: MapId;
  /** who fights: you, then the bot */
  who: [FighterId, FighterId];
  /** ids of ready-made techniques, or of the player's own */
  mine: string;
  theirs: string;
  style: BotStyle;
}

/** A moment the fight stops, or slows down, for. */
export interface Scene {
  kind: "cast" | "finish";
  side: Side;
  line: string;
  voice: Voice;
  /** the technique's name, for a cast */
  title: string;
  t: number;
  /** when the camera cuts to the face */
  cut: number;
  end: number;
}

export interface FighterView {
  hp: number;
  energy: number;
  wins: number;
  technique: Technique | null;
  cost: number;
  ready: boolean;
  cooldown: number;
  chain: number;
  repeats: number;
  lastMove: Move | null;
  banned: Move | null;
  scrambled: boolean;
  dodge: boolean;
  /** hits landed on this fighter in the current string */
  string: number;
  /** seconds left on this fighter's own technique */
  active: number;
  /** seconds until a technique already used takes hold */
  coming: number;
  shield: number;
  sealed: string | null;
}

export interface View {
  phase: State["phase"];
  round: number;
  clock: number;
  tick: number;
  paused: boolean;
  roundWinner: Side | null;
  fighters: [FighterView, FighterView];
  /** what a well-timed press would do right now */
  prompt: "juggle" | "chase" | "parry" | null;
  locked: boolean;
  /** which way to turn to see the bot, when it is out of view */
  foeAt: "left" | "right" | null;
  message: { text: string; detail: string; side: Side | null; id: number } | null;
  /** the close-up on screen, and how much of its line has been said */
  scene: { side: Side; line: string; said: number; voice: Voice; title: string } | null;
}

const NONE = { light: false, heavy: false, dodge: false, parry: false, tech: false, jump: false };
type Press = keyof typeof NONE;
const KEYS: Record<string, keyof typeof HELD | Press> = {
  KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
  ArrowUp: "lookUp", ArrowDown: "lookDown", ArrowLeft: "lookLeft", ArrowRight: "lookRight",
  KeyJ: "light", KeyK: "heavy", Space: "dodge", KeyC: "jump", KeyF: "parry", KeyL: "tech", KeyE: "tech", ShiftLeft: "run", ShiftRight: "run",
};
const HELD = {
  up: false, down: false, left: false, right: false, run: false,
  lookUp: false, lookDown: false, lookLeft: false, lookRight: false,
};
const PITCH = [-0.3, 0.75];
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const HUD_EVERY = 4;
/** seconds for each letter of a line */
const SPEAK = 0.042;

/** Owns one match: turns key presses into input, steps the fight, and publishes a view for the HUD. */
export class GameController {
  readonly state: State;
  /** positions before the latest tick, used to smooth movement between ticks */
  readonly prev = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
  alpha = 1;
  view: View;

  private bot: Bot;
  private held = { ...HELD };
  private pressed = { ...NONE };
  /** camera direction: yaw 0 looks toward -z, positive pitch looks down */
  yaw = 0;
  pitch = 0.16;
  private leaning = 0;
  private locked = false;
  private strolling = false;
  private training: boolean;
  private spare = 0;
  private paused = false;
  private message: View["message"] = null;
  private messageUntil = 0;
  private hudListeners = new Set<() => void>();
  private eventListeners = new Set<(e: GameEvent) => void>();

  get rehearsing() {
    return this.rehearsal >= 0;
  }

  readonly map: MapId;
  readonly who: Setup["who"];
  /** both techniques with their looks and lines */
  made: [Made | null, Made | null];
  scene: Scene | null = null;
  /** where each fighter's face is, kept up to date by whoever draws them */
  readonly faces = [new Float32Array(3), new Float32Array(3)];
  private spoke: [number, number] = [0, 0];
  private rehearsal = -1;
  private showLines = true;

  constructor(setup: Setup, seed: number, made?: [Made | null, Made | null]) {
    this.made = made ?? [setup.mine, setup.theirs].map((id) => READY.find((t) => t.id === id) ?? null) as [Made | null, Made | null];
    this.map = setup.map;
    this.who = setup.who;
    this.training = setup.style === "dummy";
    this.state = createMatch(this.made[0], this.made[1]);
    this.bot = createBot(setup.style, seed);
    this.faceFoe();
    this.view = this.buildView();
  }

  /** The dusk arena is only painted on one side, so its camera stays put. */
  get freeCamera() {
    return this.map === "lookout" && this.rehearsal < 0;
  }

  private faceFoe() {
    if (this.freeCamera) this.yaw = this.foeYaw();
    this.pitch = 0.16;
  }
  private foeYaw() {
    const [a, b] = this.state.fighters;
    return Math.atan2(a.x - b.x, a.z - b.z);
  }

  /** Turns the camera, in radians. */
  look(dx: number, dy: number) {
    if (!this.freeCamera || this.paused) return;
    if (!this.locked) this.yaw -= dx;
    this.pitch = Math.max(PITCH[0], Math.min(PITCH[1], this.pitch + dy));
  }

  /** Turns the creator's view. */
  orbit(dx: number, dy: number) {
    this.yaw -= dx;
    this.pitch = Math.max(0, Math.min(1.2, this.pitch + dy));
  }

  /** Extra angle the camera has swung round by, so that movement keys still match the picture. */
  lean(by: number) {
    this.leaning = by;
  }

  /** Called once a frame: arrow keys, and following the opponent when locked on. */
  turnCamera(dt: number) {
    if (!this.freeCamera || this.paused) return;
    const h = this.held;
    this.look((Number(h.lookRight) - Number(h.lookLeft)) * 2.6 * dt, (Number(h.lookDown) - Number(h.lookUp)) * 1.4 * dt);
    const [a, b] = this.state.fighters;
    if (this.locked && Math.hypot(a.x - b.x, a.z - b.z) > 0.8) this.yaw += turnTo(this.yaw, this.foeYaw()) * (1 - Math.exp(-7 * dt));
  }

  subscribe = (fn: () => void) => {
    this.hudListeners.add(fn);
    return () => void this.hudListeners.delete(fn);
  };
  getView = () => this.view;
  onEvent = (fn: (e: GameEvent) => void) => {
    this.eventListeners.add(fn);
    return () => void this.eventListeners.delete(fn);
  };

  setPaused(on: boolean) {
    if (this.state.phase === "matchEnd") return;
    this.paused = on;
    this.releaseKeys();
    this.publish();
  }

  /** Returns true if the key belongs to the game. */
  key(code: string, down: boolean, repeat: boolean): boolean {
    if (code === "Escape" || code === "KeyP") {
      if (down && !repeat) this.setPaused(!this.paused);
      return true;
    }
    if (code === "KeyQ" && this.freeCamera) {
      if (down && !repeat && !this.paused) {
        this.locked = !this.locked;
        this.publish();
      }
      return true;
    }
    if (code === "KeyX") {
      if (down && !repeat && !this.paused) this.strolling = !this.strolling;
      return true;
    }
    const k = KEYS[code];
    if (!k || this.paused) return false;
    if (this.scene && k in NONE) {
      if (down && !repeat) this.skip();
      return true;
    }
    if (k in this.held) this.held[k as keyof typeof HELD] = down;
    else if (down && !repeat) this.pressed[k as Press] = true;
    return true;
  }
  press(k: "light" | "heavy") {
    if (this.scene) this.skip();
    else if (!this.paused) this.pressed[k] = true;
  }
  releaseKeys() {
    this.held = { ...HELD };
    this.pressed = { ...NONE };
  }

  advance(dt: number) {
    if (this.paused) return;
    if (this.scene) {
      this.scene.t += dt;
      if (this.scene.t >= this.scene.end) this.scene = null;
      this.publish();
      if (this.scene?.kind === "cast") return;
    }
    // A long hitch slows the fight down instead of skipping ahead.
    this.spare = Math.min(this.spare + dt * TPS * this.pace, 5);
    while (this.spare >= 1) {
      this.spare -= 1;
      this.tick();
      if (this.scene?.kind === "cast") this.spare = 0;
    }
    this.alpha = this.spare;
  }

  /** How fast time runs: slowed right down for the last hit of a round. */
  get pace() {
    const c = this.scene;
    return c?.kind !== "finish" ? 1 : c.t < c.cut ? 0.2 : 0.3;
  }
  /** The camera is on a face: whose, and for how long. */
  get closeUp() {
    const c = this.scene;
    return c && c.t >= c.cut ? { side: c.side, t: c.t - c.cut, voice: c.voice, talking: c.line !== "" && c.t - c.cut < c.line.length * SPEAK + 0.15 } : null;
  }

  /** Stops the fight for a line. The same technique only does it once a round. */
  private speak(kind: Scene["kind"], side: Side) {
    const t = this.made[side];
    const line = t?.lines[kind] ?? "";
    if (!this.showLines || (kind === "cast" && (!line || this.spoke[side] === this.state.round))) return;
    if (kind === "cast") this.spoke[side] = this.state.round;
    const cut = kind === "finish" ? 1.1 : 0;
    this.scene = { kind, side, line, voice: t?.lines.voice ?? "calm", title: kind === "cast" ? t!.name : "", t: 0, cut, end: cut + (line ? 1.1 + line.length * SPEAK : 0) };
  }
  skip() {
    if (this.scene && this.scene.t > 0.25) this.scene = null;
  }

  /** Creator preview: plays one technique over and over on a partner who just stands there. */
  rehearse(made: Made) {
    this.made = [made, null];
    this.showLines = false;
    if (this.rehearsal < 0) [this.yaw, this.pitch] = [0.3, 0.12];
    this.rehearsal = 0;
    this.scene = null;
    this.publish();
  }
  /** Plays one of the technique's lines, whatever is going on. */
  recite(kind: Scene["kind"]) {
    if (!this.made[0]?.lines[kind]) return;
    this.showLines = true;
    this.spoke = [0, 0];
    this.speak(kind, 0);
    if (this.scene) this.scene.end -= this.scene.cut;
    if (this.scene) this.scene.cut = 0;
    this.showLines = false;
  }

  private rehearseTick(): [Input, Input] {
    const s = this.state;
    const t = this.made[0]!;
    const run = s.fighters[0].technique;
    const now = this.rehearsal++;
    const echo = t.effects.some((e) => e.kind === "echo");
    const wait = echo ? 110 : 45;
    const shown = Math.max(0, ...t.look.layers.map((l) => (l.when === "during" ? 0 : l.delay + l.time)));
    const length = wait + (run ? castDelay(run) : 0) + Math.max(shown * TPS, t.effects.some((e) => ["slow", "seal", "haste", "reshape", "rule", "screen"].includes(e.kind)) ? Math.min(4, t.duration) * TPS : 0, echo ? 150 : 0) + 50;
    if (now === 0 || now > length) {
      const gap = isAimed(t) && t.reach !== "burst" ? 5.5 : 2.6;
      const fresh = createMatch({ ...t, trigger: t.trigger === "charge" ? "charge" : "press", vows: t.vows.filter((v) => v === "telegraph") }, null);
      Object.assign(s, fresh, { tick: s.tick, phase: "fight", props: fresh.props.map((p) => ({ ...p, hp: 0 })) });
      s.fighters.forEach((f, i) => Object.assign(f, { x: (i ? 1 : -1) * gap / 2, z: 2, energy: 100, hp: i ? 100 : 60 }));
      s.fighters.forEach((f, i) => Object.assign(this.prev[i], { x: f.x, y: f.y, z: f.z }));
      this.rehearsal = 1;
      for (const fn of this.eventListeners) fn({ kind: "fight" });
    }
    s.clock = 60 * TPS;
    s.fighters.forEach((f) => (f.hp = Math.max(f.hp, 30)));
    return [{ ...NO_INPUT, tech: now === wait, light: echo && (now === 20 || now === 42 || now === 66) }, NO_INPUT];
  }

  private tick() {
    const s = this.state;
    s.fighters.forEach((f, i) => {
      this.prev[i].x = f.x;
      this.prev[i].y = f.y;
      this.prev[i].z = f.z;
    });
    const round = s.round;
    // Movement follows the camera: up is always away from the player.
    const side = Number(this.held.right) - Number(this.held.left);
    const ahead = Number(this.held.up) - Number(this.held.down);
    const [cos, sin] = [Math.cos(this.yaw + this.leaning), Math.sin(this.yaw + this.leaning)];
    const mine: Input = { mx: side * cos - ahead * sin, mz: -side * sin - ahead * cos, run: this.held.run, walk: this.strolling, ...this.pressed };
    this.pressed = { ...NONE };
    step(s, this.rehearsal >= 0 ? this.rehearseTick() : [mine, think(this.bot, s, 1)]);
    if (this.training && this.rehearsal < 0) this.heal();
    if (s.round !== round) this.faceFoe();
    if (s.round !== round) s.fighters.forEach((f, i) => Object.assign(this.prev[i], { x: f.x, y: f.y, z: f.z }));
    for (const e of s.events) {
      this.describe(e);
      if (e.kind === "cast") this.speak("cast", e.side);
      if (e.kind === "roundEnd" && e.winner !== null && !e.timeout) this.speak("finish", e.winner);
      for (const fn of this.eventListeners) fn(e);
    }
    if (this.message && s.tick > this.messageUntil) this.message = null;
    if (s.tick % HUD_EVERY === 0 || s.events.length > 0) this.publish();
  }

  /** Training never ends: the partner recovers after each string, and so do you. */
  private heal() {
    const s = this.state;
    s.clock = Math.max(s.clock, 60 * TPS);
    for (const f of s.fighters) if (f.string === 0 && f.stun === 0) f.hp = Math.min(100, f.hp + 1);
    s.fighters[0].energy = Math.max(s.fighters[0].energy, 50);
  }

  private say(text: string, detail: string, side: Side | null, seconds = 1.8) {
    this.message = { text, detail, side, id: this.state.tick };
    this.messageUntil = this.state.tick + seconds * TPS;
  }

  private describe(e: GameEvent) {
    const who = (side: Side) => (side === 0 ? "You" : "Bot");
    if (e.kind === "fight") this.say("Fight", "", null, 0.8);
    if (e.kind === "cast") {
      const detail = e.banned
        ? `${e.side === 0 ? "The bot's" : "Your"} ${e.banned} now costs 8 health`
        : `${who(e.side)} used it`;
      this.say(e.name, detail, e.side);
    }
    if (e.kind === "parry") this.say("Parry", e.side === 0 ? "The bot is wide open" : "You are wide open", e.side, 1);
    if (e.kind === "cancelled") this.say(`${e.name} stopped`, e.side === 0 ? "You were hit first" : "You hit them in time", e.side);
    if (e.kind === "broken") this.say(`${e.name} broken`, e.side === 0 ? "The bot countered you" : "You countered it", e.side);
  }

  private publish() {
    this.view = this.buildView();
    for (const fn of this.hudListeners) fn();
  }

  private buildView(): View {
    const s = this.state;
    const one = (side: Side): FighterView => {
      const f = s.fighters[side];
      const ghost = s.ghosts.find((g) => g.owner === side);
      return {
        hp: f.hp, energy: f.energy, wins: f.wins, technique: f.technique,
        cost: f.technique ? energyCost(f.technique) : 0,
        ready: techReady(s, side), cooldown: f.techCd / TPS, chain: f.chain,
        repeats: f.repeats, lastMove: f.lastMove, banned: bannedMove(s, side),
        scrambled: isScrambled(s, side), dodge: canDodge(s, side), string: f.string,
        coming: ((c) => (c ? (c.delay - c.t) / TPS : 0))(castOf(s, side)), shield: f.shield, sealed: sealedMove(s, side),
        active: ghost ? (ghost.frames.length - ghost.i) / TPS : (effectOf(s, side)?.left ?? 0) / TPS,
      };
    };
    const off = this.freeCamera ? turnTo(this.yaw, this.foeYaw()) : 0;
    const c = this.scene;
    return {
      scene: c && c.t >= c.cut && c.line ? { side: c.side, line: c.line, said: Math.floor((c.t - c.cut - 0.15) / SPEAK), voice: c.voice, title: c.title } : null,
      foeAt: s.phase !== "fight" || Math.abs(off) < 0.75 ? null : off > 0 ? "left" : "right",
      phase: s.phase, round: s.round, clock: Math.max(0, Math.ceil(s.clock / TPS)), tick: s.tick,
      paused: this.paused, roundWinner: s.roundWinner, fighters: [one(0), one(1)], message: this.message, locked: this.locked,
      prompt: s.phase !== "fight" ? null
        : canJuggle(s, 0) ? "juggle"
        : canChase(s, 0) ? "chase"
        : s.fighters[1].move === "chase" && s.fighters[0].parryCd === 0 ? "parry" : null,
    };
  }
}
