import { along, placeAt } from "@/game/city";
import { CURSES, gradeName, type CurseId } from "@/game/curses";
import { createOuting, dread, venture, type Outing } from "@/game/roam";
import { earn, FULL, LEVELS, levelAt, type Gain } from "@/game/progress";
import { createProwler, prowl, type Prowler } from "@/game/prowl";
import { record } from "./record";
import { createBot, think, type Bot, type BotStyle } from "@/game/bot";
import {
  AIM, CLASH_TICKS, clashOdds, bannedMove, canChase, canDodge, canJuggle, castOf, chainOf, createMatch, effectOf, canOpen, costOf, gradeOf, isScrambled, NO_INPUT, sealedMove, shelled, step, techReady, TPS,
  type Fighter, type GameEvent, type Input, type Move, type Side, type State,
} from "@/game/sim";
import { READY, type Made } from "@/game/custom";
import type { Voice } from "@/game/look";
import { AHEAD } from "@/game/path";
import { GRADES, isAimed, LINKS, stages, type Grade, type Link, type Technique } from "@/game/techniques";
import type { FighterId } from "./fighters";
import type { Brush } from "./cinder";
import { CLASH_BEATS, FILM, type Part } from "./film";

export type MapId = "city" | "ward" | "lookout" | "observatory" | "backstreet";

export interface Setup {
  map: MapId;
  /** who fights: you, then the bot */
  who: [FighterId, FighterId];
  /** ids of ready-made techniques, or of the player's own */
  mine: string;
  theirs: string;
  style: BotStyle;
  /** what each wears, if not their usual clothes */
  outfits?: [string?, string?];
  /** a curse to fight instead of the bot */
  curse?: CurseId | null;
  /** everything unlocked, and nothing earned */
  practice?: boolean;
}

/** What a match was worth. */
export interface Result { gain: Gain; before: number; after: number; from: number; to: number; won: boolean }

/** A moment the fight stops, or slows down, for. */
export interface Scene {
  /** a spoken line, the last hit of a round, or one part of a filmed technique */
  kind: "cast" | "finish" | Part;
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
  /** 0 to 100, whatever full health is */
  hp: number;
  life: number;
  /** the name of the level that opens the technique, if it is still shut */
  shut: string | null;
  cap: number;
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
  /** between two steps: which one is next, of how many, what it waits for, and for how long */
  next: { step: number; of: number; when: Link; armed: boolean; left: number } | null;
  shield: number;
  sealed: string | null;
  /** cursed energy control, 0 to 100, and the grade it has reached */
  control: number;
  grade: Grade;
  focusing: boolean;
  /** could open their domain now; has already done so this round */
  canOpen: boolean;
  opened: boolean;
}

export interface View {
  phase: State["phase"];
  round: number;
  clock: number;
  tick: number;
  paused: boolean;
  /** what the second fighter is called, and what it is */
  foe: string;
  foeGrade: string | null;
  /** the open city: where you are, what you have done there, and what is after you. Null in an arena */
  city: { place: string; beaten: number; points: number; level: string; hunters: number; dread: number; /** the second fighter is close enough to matter */ near: boolean } | null;
  goal: number;
  result: Result | null;
  roundWinner: Side | null;
  fighters: [FighterView, FighterView];
  /** what a well-timed press would do right now */
  prompt: "juggle" | "chase" | "parry" | null;
  locked: boolean;
  /** which way to turn to see the bot, when it is out of view */
  foeAt: "left" | "right" | null;
  message: { text: string; detail: string; side: Side | null; id: number } | null;
  /** the close-up on screen, and how much of its line has been said */
  /** a filmed technique has the screen: its name, once it should be shown */
  film: { title: string; rule: string; side: Side } | null;
  /** the domain everyone is standing in */
  domain: { name: string; rule: string; side: Side; left: number; shell: boolean } | null;
  /** two domains are fighting over the place: their names, your chance in percent, and the seconds left */
  clash: { names: [string, string]; odds: number; left: number; first: Side } | null;
  /** the hand sign is being made: the moment to stop it */
  sign: Side | null;
  scene: { side: Side; line: string; said: number; voice: Voice; title: string } | null;
}

const NONE = { light: false, heavy: false, dodge: false, parry: false, tech: false, jump: false, domain: false };
type Press = keyof typeof NONE;
const KEYS: Record<string, keyof typeof HELD | Press> = {
  KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
  ArrowUp: "lookUp", ArrowDown: "lookDown", ArrowLeft: "lookLeft", ArrowRight: "lookRight",
  KeyJ: "light", KeyK: "heavy", Space: "dodge", KeyC: "jump", KeyF: "parry", KeyL: "tech", KeyE: "tech", KeyR: "domain", KeyV: "focus", ShiftLeft: "run", ShiftRight: "run",
};
const HELD = {
  up: false, down: false, left: false, right: false, run: false, focus: false,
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
  private prowler: Prowler | null;
  private readonly caught: CurseId | null;
  /** the open city, if this is one */
  readonly outing: Outing | null;
  private trip = { from: 0, start: 0, points: 0, beaten: new Map<CurseId, number>() };
  /** where every curse of the city was before the latest tick */
  readonly was = new Map<number, { x: number; y: number; z: number }>();
  /** how wrong the air is, 0 to 1 */
  gloom = 0;
  /** the player's level; null when nothing is at stake */
  level: number | null;
  private result: Result | null = null;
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

  /** The curse being fought. In the city, whichever matters most right now. */
  get curse(): CurseId | null {
    return this.outing ? this.state.fighters[1].curse!.id : this.caught;
  }
  /** The curse an event is about. */
  body(who: number | undefined): Fighter {
    const s = this.state;
    return s.others?.find((f) => f.id === who) ?? s.fallen.find((f) => f.id === who) ?? s.fighters[1];
  }

  get rehearsing() {
    return this.rehearsal >= 0;
  }

  readonly map: MapId;
  readonly who: Setup["who"];
  readonly outfits: NonNullable<Setup["outfits"]>;
  /** both techniques with their looks and lines */
  made: [Made | null, Made | null];
  scene: Scene | null = null;
  /** the latest clash: who had the left half, and how much of the ground, 0 to 1 */
  readonly border: { west: Side; share: number } = { west: 0, share: 0.5 };
  /** where each fighter's face is, kept up to date by whoever draws them */
  readonly faces = [new Float32Array(3), new Float32Array(3)];
  /** the brush of whoever paints with one: its tip, and where the hair is bound */
  readonly brushes: [Brush | null, Brush | null] = [null, null];
  private spoke: [number, number] = [0, 0];
  private rehearsal = -1;
  /** how long nothing has been going on in the preview */
  private quiet = 0;
  private showLines = true;

  constructor(setup: Setup, seed: number, made?: [Made | null, Made | null]) {
    this.made = made ?? [setup.mine, setup.theirs].map((id) => READY.find((t) => t.id === id) ?? null) as [Made | null, Made | null];
    this.map = setup.map;
    this.who = setup.who;
    this.outfits = setup.outfits ?? [];
    const city = setup.map === "city";
    this.caught = city ? null : setup.curse ?? null;
    if (city || this.caught) this.made[1] = null;
    this.training = !city && !this.caught && setup.style === "dummy";
    this.level = this.training || setup.practice ? null : levelAt(record.get().points);
    // Training starts one step from everything, so the climb can still be felt.
    this.outing = city ? createOuting(this.made[0], setup.practice ? 60 : 0, this.level === null ? FULL : LEVELS[this.level], seed) : null;
    this.trip.from = this.level ?? 0;
    this.trip.start = record.get().points;
    this.state = this.outing?.s ?? createMatch(this.made[0], this.made[1], this.training || setup.practice ? 60 : 0, {
      curse: this.caught ?? undefined,
      // The bot is as far along as you are.
      levels: this.level === null ? [FULL, FULL] : [LEVELS[this.level], LEVELS[this.level]],
    });
    this.prowler = this.caught ? createProwler(seed) : null;
    this.bot = createBot(setup.style, seed);
    if (!this.outing) this.faceFoe();
    this.view = this.buildView();
  }

  /** The dusk arena is only painted on one side, so its camera stays put. */
  get freeCamera() {
    return this.map !== "observatory" && this.rehearsal < 0;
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
    const gap = Math.hypot(a.x - b.x, a.z - b.z);
    if (this.locked && gap > 0.8 && (!this.outing || gap < AIM)) this.yaw += turnTo(this.yaw, this.foeYaw()) * (1 - Math.exp(-7 * dt));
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
      if (this.scene.t >= this.scene.end) this.scene = this.scene.kind === "wind" ? this.shoot("stroke", this.scene.side) : null;
      this.publish();
      if (this.holding) return;
    }
    // A long hitch slows the fight down instead of skipping ahead.
    this.spare = Math.min(this.spare + dt * TPS * this.pace, 5);
    while (this.spare >= 1) {
      this.spare -= 1;
      this.tick();
      if (this.holding) this.spare = 0;
    }
    this.alpha = this.spare;
  }

  /** How fast time runs: slowed right down for the last hit of a round. */
  get pace() {
    const c = this.scene;
    // The blow lands at full speed, hangs, and then time catches up.
    if (c?.kind === "land") return c.t < 0.16 ? 1 : c.t < 1.85 ? 0.2 : 0.2 + 0.8 * Math.min(1, (c.t - 1.85) / 0.8);
    if (c?.kind === "miss") return 0.45;
    return c?.kind !== "finish" ? 1 : c.t < c.cut ? 0.2 : 0.3;
  }
  /** The fight waits: someone is speaking, or winding up on film. */
  get holding() {
    return this.scene?.kind === "cast" || this.scene?.kind === "wind" || this.scene?.kind === "open" || this.scene?.kind === "clash" || this.scene?.kind === "won";
  }
  /** The part of a filmed technique on screen, if any. */
  get film(): { part: Part; t: number; side: Side } | null {
    const c = this.scene;
    return c && c.kind !== "cast" && c.kind !== "finish" ? { part: c.kind, t: c.t, side: c.side } : null;
  }
  private shoot(kind: Part, side: Side): Scene {
    return { kind, side, line: "", voice: "calm", title: this.made[side]?.name ?? "", t: 0, cut: Infinity, end: FILM[kind] };
  }
  /** The camera is on a face: whose, and for how long. */
  get closeUp() {
    const c = this.scene;
    return c && c.t >= c.cut ? { side: c.side, t: c.t - c.cut, voice: c.voice, talking: c.line !== "" && c.t - c.cut < c.line.length * SPEAK + 0.15 } : null;
  }

  /** Stops the fight for a line. The same technique only does it once a round. */
  private speak(kind: "cast" | "finish", side: Side) {
    const t = this.made[side];
    const line = t?.lines[kind] ?? "";
    if (!this.showLines || (kind === "cast" && (!line || this.spoke[side] === this.state.round))) return;
    if (kind === "cast") this.spoke[side] = this.state.round;
    const cut = kind === "finish" ? 1.1 : 0;
    this.scene = { kind, side, line, voice: t?.lines.voice ?? "calm", title: kind === "cast" ? t!.name : "", t: 0, cut, end: cut + (line ? 1.1 + line.length * SPEAK : 0) };
  }
  /** Whoever draws a painter says where their brush is. */
  dip(side: Side, brush: Brush | null) {
    this.brushes[side] = brush;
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
  recite(kind: "cast" | "finish") {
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
    const now = this.rehearsal++;
    const all = stages(t);
    const echo = all.some((x) => x.effects.some((e) => e.kind === "echo"));
    const wait = echo ? 110 : 45;
    const shown = Math.max(0, ...t.look.layers.map((l) => (l.when === "during" ? 0 : l.delay + l.time)));
    // Goes round again once everything has happened and been seen.
    const busy = s.casts.length > 0 || s.chains.length > 0 || s.ghosts.length > 0 || s.effects.some((e) => e.left > (e.technique.duration - 4) * TPS);
    this.quiet = now <= wait + 1 || busy ? 0 : this.quiet + 1;
    if (now === 0 || this.quiet > shown * TPS + 50 || now > 20 * TPS) {
      this.quiet = 0;
      const gap = isAimed(t) && t.reach !== "burst" ? (t.reach === "drawn" ? AHEAD : 5.5) : 2.6;
      const fresh = createMatch({ ...t, trigger: t.trigger === "charge" ? "charge" : "press", vows: t.vows.filter((v) => v === "telegraph") }, null, 25);
      Object.assign(s, fresh, { tick: s.tick, phase: "fight", props: fresh.props.map((p) => ({ ...p, hp: 0 })) });
      s.fighters.forEach((f, i) => Object.assign(f, { x: (i ? 1 : -1) * gap / 2, z: 2, energy: 100, hp: i ? 100 : 60 }));
      s.fighters.forEach((f, i) => Object.assign(this.prev[i], { x: f.x, y: f.y, z: f.z }));
      this.rehearsal = 1;
      for (const fn of this.eventListeners) fn({ kind: "fight" });
    }
    s.clock = 60 * TPS;
    s.fighters.forEach((f) => (f.hp = Math.max(f.hp, 30)));
    // The partner does whatever the next step is waiting for.
    const [c, next] = [s.casts.find((x) => x.owner === 0), chainOf(s, 0)];
    const [me, foe] = s.fighters;
    const missing = !!c && t.then?.[c.step]?.when === "miss";
    if (missing) foe.grace = 2;
    const waited = !!next && !next.armed && next.left < (LINKS[next.when].window ?? 0) * TPS - 25;
    const partner: Input = {
      ...NO_INPUT, dodge: (waited && next.when === "dodge") || (missing && c.t === Math.max(1, c.delay - 9)), mz: missing || next?.when === "dodge" ? 1 : 0,
      mx: waited && next.when === "near" ? Math.sign(me.x - foe.x) : 0,
    };
    return [{ ...NO_INPUT, tech: now === wait || (waited && next.when === "again"), light: echo && (now === 20 || now === 42 || now === 66) }, partner];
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
    const mine: Input = { mx: side * cos - ahead * sin, mz: -side * sin - ahead * cos, run: this.held.run, walk: this.strolling, focus: this.held.focus, ...this.pressed };
    this.pressed = { ...NONE };
    if (this.outing) this.roam(this.outing, mine);
    else step(s, this.rehearsal >= 0 ? this.rehearseTick() : [mine, this.prowler ? prowl(this.prowler, s, 1) : think(this.bot, s, 1)]);
    if (this.training && this.rehearsal < 0) this.heal();
    if (s.round !== round) this.faceFoe();
    if (s.round !== round) s.fighters.forEach((f, i) => Object.assign(this.prev[i], { x: f.x, y: f.y, z: f.z }));
    if (s.phase === "matchEnd" && !this.outing && !this.result && this.level !== null && this.rehearsal < 0) this.settle(this.level);
    if (this.outing && s.phase === "matchEnd" && !this.result) this.homecoming();
    for (const e of s.events) {
      this.describe(e);
      if (e.kind === "cast" && this.made[e.side]?.film && this.who[e.side] === "quill" && this.showLines) this.scene = this.shoot("wind", e.side);
      else if (e.kind === "cast") this.speak("cast", e.side);
      if (e.kind === "gone") this.reward(e.curse);
      if (e.kind === "blast" && this.scene?.kind === "stroke") this.scene = this.shoot(e.hit ? "land" : "miss", e.side);
      if (e.kind === "domain" && e.state === "open" && this.showLines) this.scene = this.shoot("open", e.side);
      if (e.kind === "clash" && e.state === "start") {
        // It threw them apart: nobody slides there.
        s.fighters.forEach((f, i) => Object.assign(this.prev[i], { x: f.x, y: f.y, z: f.z }));
        for (const f of s.fighters) this.was.set(f.id, { x: f.x, y: f.y, z: f.z });
      }
      if (e.kind === "clash" && this.showLines) this.scene = this.shoot(e.state === "start" ? "clash" : "won", e.side);
      if (e.kind === "cancelled" && this.film?.side === e.side) this.scene = null;
      if (e.kind === "roundEnd" && e.winner !== null && !e.timeout) this.speak("finish", e.winner);
      for (const fn of this.eventListeners) fn(e);
    }
    if (s.clash) {
      const odds = clashOdds(s);
      Object.assign(this.border, { west: s.clash.west, share: s.clash.west === 0 ? odds : 1 - odds });
    }
    if (this.message && s.tick > this.messageUntil) this.message = null;
    if (s.tick % HUD_EVERY === 0 || s.events.length > 0) this.publish();
  }

  /** One tick of the city. */
  private roam(o: Outing, mine: Input) {
    const { s } = o;
    const all = () => [...o.curses.map((c) => c.body), ...s.fallen];
    const note = () => { for (const f of all()) this.was.set(f.id, { x: f.x, y: f.y, z: f.z }); };
    note();
    const taken = s.taken;
    o.held = this.locked;
    venture(o, mine);
    // Into a domain and out of it again: nobody slides across the city.
    if (s.taken !== taken) {
      note();
      const [me] = s.fighters;
      Object.assign(this.prev[0], { x: me.x, y: me.y, z: me.z });
    }
    const lead = s.fighters[1];
    Object.assign(this.prev[1], this.was.get(lead.id) ?? { x: lead.x, y: lead.y, z: lead.z });
    if (s.tick % 120 === 0) for (const id of this.was.keys()) if (!all().some((f) => f.id === id)) this.was.delete(id);
    this.gloom = dread(o);
  }

  /** A curse of the city is gone: its points count at once. */
  private reward(curse: CurseId) {
    const [me] = this.state.fighters;
    const { grade, name } = CURSES[curse];
    this.trip.beaten.set(curse, (this.trip.beaten.get(curse) ?? 0) + 1);
    if (grade === 0) this.speak("finish", 0);
    if (this.level === null) return this.say(`${name} is gone`, gradeName(grade), 0, 2);
    const { points } = earn(this.level, true, me.tally, grade);
    me.tally = { parry: 0, slip: 0, flash: 0 };
    record.add(points, curse);
    this.trip.points += points;
    const now = levelAt(record.get().points);
    if (now > this.level) {
      this.level = now;
      Object.assign(me, { cap: LEVELS[now].cap, depth: LEVELS[now].depth });
      return this.say(LEVELS[now].name, LEVELS[now].opens, 0, 4);
    }
    this.say(`${name} is gone`, `+${points} cursed energy`, 0, 2);
  }

  /** The player has fallen: what the whole outing came to. */
  private homecoming() {
    if (this.level === null) return;
    const lines = [...this.trip.beaten].map(([id, n]) => ({ text: n > 1 ? `${CURSES[id].name}, ${n} times` : CURSES[id].name, points: 0 }));
    this.result = { gain: { points: this.trip.points, lines, factor: 1, why: "" }, before: this.trip.start, after: this.trip.start + this.trip.points, from: this.trip.from, to: this.level, won: false };
  }

  /** The match is over: what it was worth is added to the player's record, once. */
  private settle(level: number) {
    const [me, foe] = this.state.fighters;
    const won = me.wins > foe.wins;
    const gain = earn(level, won, me.tally, this.curse ? CURSES[this.curse].grade : null);
    const before = record.get().points;
    record.add(gain.points, won ? this.curse : null);
    this.result = { gain, before, after: before + gain.points, from: level, to: levelAt(before + gain.points), won };
  }
  get foe() {
    return this.curse ? CURSES[this.curse].name : "Bot";
  }

  /** Training never ends: the partner recovers after each string, and so do you. */
  private heal() {
    const s = this.state;
    s.clock = Math.max(s.clock, 60 * TPS);
    for (const f of s.fighters) if (f.string === 0 && f.stun === 0) f.hp = Math.min(f.maxHp, f.hp + 1);
    s.fighters[0].energy = Math.max(s.fighters[0].energy, s.fighters[0].control >= 100 ? 90 : 50);
    // Practise the domain as often as you like.
    if (!s.domain && !s.opening) s.fighters[0].opened = false;
  }

  private say(text: string, detail: string, side: Side | null, seconds = 1.8) {
    this.message = { text, detail, side, id: this.state.tick };
    this.messageUntil = this.state.tick + seconds * TPS;
  }

  private town(): View["city"] {
    const o = this.outing;
    if (!o) return null;
    const [me, foe] = this.state.fighters;
    const at = this.state.taken?.at[0] ?? me;
    const gap = Math.hypot(me.x - foe.x, me.z - foe.z);
    const hunters = o.curses.filter((c) => c.mood === "hunt");
    return {
      place: placeAt(at.x, at.z)?.name ?? "Kagami Ward", beaten: [...this.trip.beaten.values()].reduce((a, b) => a + b, 0), points: this.trip.points,
      level: this.level === null ? "Practice" : LEVELS[this.level].name, hunters: hunters.length, dread: this.gloom,
      near: gap < AIM && (hunters.some((c) => c.body === foe) || (gap < 9 && along(me.x, me.z, foe.x, foe.z) >= 1)),
    };
  }

  private describe(e: GameEvent) {
    const who = (side: Side) => (side === 0 ? "You" : this.foe);
    const foe = this.curse ? this.foe : "The bot";
    const ofFoe = this.curse ? `${this.foe}'s` : "The bot's";
    if (e.kind === "fight" && this.outing) this.say("The city", "They are in the streets and in the houses. X walks softly", null, 4);
    else if (e.kind === "fight") this.say("Fight", "", null, 0.8);
    if (e.kind === "hunt" && CURSES[e.curse].grade <= 2) this.say(CURSES[e.curse].name, `${gradeName(CURSES[e.curse].grade)}. It has seen you: fight it, or run`, 1, 2.4);
    if (e.kind === "lost" && CURSES[e.curse].grade <= 2) this.say("You got away", `${CURSES[e.curse].name} has lost you`, 0, 1.8);
    if (e.kind === "cast") {
      const detail = e.banned
        ? `${e.side === 0 ? ofFoe : "Your"} ${e.banned} now costs 8 health`
        : `${who(e.side)} used it`;
      this.say(e.name, detail, e.side);
    }
    if (e.kind === "parry") this.say("Parry", e.side === 0 ? `${foe} is wide open` : "You are wide open", e.side, 1);
    if (e.kind === "cancelled") this.say(`${e.name} stopped`, e.side === 0 ? "You were hit first" : "You hit them in time", e.side);
    if (e.kind === "grade" && !(e.side === 1 && this.curse)) this.say(`${e.side === 0 ? "" : `${this.foe}: `}${GRADES[e.grade].name}`, this.unlocked(e.side, e.grade), e.side, 2.2);
    if (e.kind === "flash") this.say("Black Impact", e.side === 0 ? `${foe} timed it perfectly` : "Perfectly timed", e.side === 0 ? 1 : 0, 1.6);
    if (e.kind === "sign") this.say(e.side === 0 ? "Hand sign" : `${foe} is opening a domain`, e.side === 0 ? "Do not get hit" : canOpen(this.state, 0) ? "Hit them, or answer with R" : "Hit them now to stop it", e.side, 0.6);
    if (e.kind === "domain" && e.state !== "open") {
      const end = { over: "The domain fades", broken: "Domain broken", clash: "Both domains break" }[e.state];
      this.say(end, e.state === "broken" ? (e.side === 0 ? "You were hit too often" : "You broke it") : e.state === "clash" ? "Neither gave way" : "", e.state === "clash" ? null : e.side);
    }
    if (e.kind === "clash") {
      if (e.state === "start") this.say("Domain clash", "Neither rule holds. Hit them to push the border", null, 1.6);
      else this.say(e.side === 0 ? "Your domain wins" : `${ofFoe} domain wins`, e.side === 0 ? "Theirs is swallowed" : "Yours is swallowed. Hold V, or hit them", e.side, 2.4);
    }
    if (e.kind === "broken") this.say(`${e.name} broken`, e.side === 0 ? `${foe} countered you` : "You countered it", e.side);
  }

  private unlocked(side: Side, grade: Grade) {
    const t = this.state.fighters[side].technique;
    if (!t) return "Cursed energy grows";
    if (grade === 1) return `${t.name} unlocked`;
    if (grade === 2) return `${t.name} grows stronger`;
    return t.domain ? `${t.domain.name} can be opened` : `${t.name} at full strength`;
  }

  private publish() {
    this.view = this.buildView();
    for (const fn of this.hudListeners) fn();
  }

  private placeOf(side: Side) {
    return this.state.fighters[side].technique?.domain?.name ?? "";
  }
  /** What is written over the film of two domains: each name in turn, then what is happening. */
  private crossing({ kind, side, t }: Scene) {
    const other = side === 0 ? 1 : 0;
    if (kind === "won") return { title: t > 0.9 ? this.placeOf(side) : "", rule: t > 1.3 ? "Nothing of the other one is left" : "" };
    if (t < CLASH_BEATS.meet) return { title: this.placeOf(t < CLASH_BEATS.answer ? other : side), rule: "" };
    return { title: t > CLASH_BEATS.meet + 0.5 ? "Domain clash" : "", rule: t > CLASH_BEATS.meet + 0.9 ? "Two places, one ground" : "" };
  }

  private buildView(): View {
    const s = this.state;
    const one = (side: Side): FighterView => {
      const f = s.fighters[side];
      const ghost = s.ghosts.find((g) => g.owner === side);
      return {
        hp: (f.hp / f.maxHp) * 100, life: f.hp, cap: f.cap, shut: side === 0 && f.technique && f.cap < GRADES[1].from ? LEVELS[1].name : null, energy: f.energy, wins: f.wins, technique: f.technique,
        cost: costOf(f), control: f.control, grade: gradeOf(f), focusing: f.focus > 12, canOpen: canOpen(s, side), opened: f.opened,
        ready: techReady(s, side), cooldown: f.techCd / TPS, chain: f.chain,
        repeats: f.repeats, lastMove: f.lastMove, banned: bannedMove(s, side),
        scrambled: isScrambled(s, side), dodge: canDodge(s, side), string: f.string,
        coming: ((c) => (c ? (c.delay - c.t) / TPS : 0))(castOf(s, side)), shield: f.shield,
        next: ((c) => c && { step: c.step + 1, of: 1 + c.whole.then!.length, when: c.when, armed: c.armed, left: (c.armed ? c.wait : c.left) / TPS })(chainOf(s, side)) ?? null, sealed: sealedMove(s, side),
        active: ghost ? (ghost.frames.length - ghost.i) / TPS : (effectOf(s, side)?.left ?? 0) / TPS,
      };
    };
    const off = this.freeCamera ? turnTo(this.yaw, this.foeYaw()) : 0;
    const c = this.scene;
    const city = this.town();
    return {
      city,
      film: this.film && { side: c!.side, ...(c!.kind === "clash" || c!.kind === "won" ? this.crossing(c!) : c!.kind === "open"
        ? { title: c!.t > 3 ? this.state.fighters[c!.side].technique?.domain?.name ?? "" : "", rule: c!.t > 3.6 ? this.state.fighters[c!.side].technique?.domain?.rule ?? "" : "" }
        : { title: c!.kind === "wind" && c!.t > 142 / 60 ? c!.title : "", rule: "" }) },
      domain: s.domain && ((d, t) => ({ name: t.name, rule: t.rule, side: d.owner, left: d.left / TPS, shell: shelled(s, d.owner === 0 ? 1 : 0) }))(s.domain, s.fighters[s.domain.owner].technique!.domain!),
      clash: s.clash && { names: [this.placeOf(0), this.placeOf(1)], odds: Math.round(clashOdds(s) * 100), left: Math.min(CLASH_TICKS, s.clash.left) / TPS, first: s.clash.first },
      sign: s.opening?.owner ?? null,
      scene: c && c.t >= c.cut && c.line ? { side: c.side, line: c.line, said: Math.floor((c.t - c.cut - 0.15) / SPEAK), voice: c.voice, title: c.title } : null,
      foeAt: s.phase !== "fight" || (city && !city.near) || Math.abs(off) < 0.75 ? null : off > 0 ? "left" : "right",
      phase: s.phase, round: s.round, clock: Math.max(0, Math.ceil(s.clock / TPS)), tick: s.tick,
      paused: this.paused, foe: this.foe, foeGrade: this.curse ? gradeName(CURSES[this.curse].grade) : null, goal: s.goal, result: this.result, roundWinner: s.roundWinner, fighters: [one(0), one(1)], message: this.message, locked: this.locked,
      prompt: s.phase !== "fight" ? null
        : canJuggle(s, 0) ? "juggle"
        : canChase(s, 0) ? "chase"
        : s.fighters[1].move === "chase" && s.fighters[0].parryCd === 0 ? "parry" : null,
    };
  }
}
