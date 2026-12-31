// Plays the real models through real fights without drawing it, and measures what the feet, hands and joints do.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createMatch, NO_INPUT, step, TPS, type Input, type State } from "@/game/sim";
import { heightAt, TERRACE_HEIGHT, TERRACE_Z } from "@/game/terrain";
import { FighterActor, type Model } from "./actor";
import { FIGHTER_IDS, FIGHTERS, type FighterId } from "./fighters";

const models = {} as Record<FighterId, Model>;
let who: FighterId = "rewind";
beforeAll(async () => {
  for (const id of FIGHTER_IDS) {
    const file = readFileSync(`public${FIGHTERS[id].url}`);
    const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
    const g = await new GLTFLoader().parseAsync(data, "");
    models[id] = { scene: g.scene, animations: g.animations };
  }
});

interface Sample { t: number; s: State; actor: FighterActor; bone: (n: string) => THREE.Vector3; turn: (n: string) => THREE.Quaternion }

/** Runs a fight and calls back after every drawn frame. */
function film(ticks: number, input: (t: number, s: State) => Partial<Input>, look: (f: Sample) => void, set?: (s: State) => void, foe?: (t: number) => Partial<Input>) {
  const s = createMatch(null, null);
  while (s.phase === "countdown") step(s, [NO_INPUT, NO_INPUT]);
  s.fighters[0].x = 0; s.fighters[0].z = 6; s.fighters[1].x = -9; s.fighters[1].z = 3;
  set?.(s);
  const actor = new FighterActor(FIGHTERS[who], models[who], { ember: false, ghost: false, technique: null });
  const me = s.fighters[0];
  actor.face(me.facing);
  for (let t = 0; t < ticks; t++) {
    step(s, [{ ...NO_INPUT, ...input(t, s) }, { ...NO_INPUT, ...foe?.(t) }]);
    const foeAt = s.fighters[1];
    for (const e of s.events) {
      const from = Math.atan2(foeAt.x - me.x, foeAt.z - me.z);
      if (e.kind === "hit" && e.side === 0) actor.struck(e.move, e.combo, from, me.facing, me.y > 0.3);
      if (e.kind === "slam" && e.side === 0) actor.slammed();
    }
    actor.root.position.set(me.x, me.y, me.z);
    actor.update({
      move: me.move, t: me.t, combo: me.combo, facing: me.facing, vx: me.vx, vy: me.vy, vz: me.vz, hp: me.hp, stunned: me.stun > 0,
      tossed: me.y < heightAt(me.x, me.z) + 0.15 ? null : me.juggled ? "up" : me.launched ? "away" : null, down: false, rewinding: false,
      gap: Math.hypot(foeAt.x - me.x, foeAt.z - me.z),
    }, s.freeze > 0 ? 0 : 1 / TPS, 1 / TPS);
    actor.root.updateWorldMatrix(true, true);
    look({
      t, s, actor,
      bone: (n) => new THREE.Vector3().setFromMatrixPosition(actor.root.getObjectByName(n)!.matrixWorld),
      turn: (n) => actor.root.getObjectByName(n)!.getWorldQuaternion(new THREE.Quaternion()),
    });
  }
}

/** Speed over the ground, in m/s, of whichever foot is flat on it. */
function slide(ticks: number, input: Parameters<typeof film>[1], from = 30, set?: (s: State) => void) {
  const seen: number[] = [];
  const last: Record<string, THREE.Vector3> = {};
  film(ticks, input, ({ t, s, bone, actor }) => {
    ["Toe_L", "Toe_R"].forEach((n, i) => {
      const at = bone(n);
      const f = s.fighters[0];
      // A gliding foot swings through just above the ground, so height alone does not say it is standing.
      const low = at.y - heightAt(f.x, f.z) < 0.05 && (who === "rewind" || actor["feet"]["feet"][i].held);
      if (last[n] && low && t > from) seen.push(Math.hypot(at.x - last[n].x, at.z - last[n].z) * TPS);
      if (low) last[n] = at;
      else delete last[n];
    });
  }, set);
  seen.sort((a, b) => a - b);
  return { n: seen.length, mid: seen[Math.floor(seen.length / 2)], high: seen[Math.floor(seen.length * 0.9)] };
}
const report = (name: string, v: object) => console.log(name, JSON.stringify(v, (_, x) => (typeof x === "number" ? +x.toFixed(3) : x)));

/** Runs in a circle, so every stride also turns. */
const circle = (t: number, rate: number) => ({ mx: Math.cos(t * rate), mz: -Math.sin(t * rate) });

describe.each(FIGHTER_IDS)("%s", (id) => {
  beforeAll(() => {
    who = id;
  });

  describe("feet", () => {
    const near = (s: State) => Object.assign(s.fighters[1], { x: 2, z: 4 });
    it.each<[string, (t: number, s: State) => Partial<Input>, ((s: State) => void)?]>([
      ["walk", (t) => ({ ...circle(t, 0.012), walk: true })],
      ["jog", (t) => circle(t, 0.022)],
      ["sprint", (t) => ({ ...circle(t, 0.03), run: true })],
      ["sidestep", (t) => ({ mx: t % 80 < 40 ? 0.6 : -0.6, mz: t % 80 < 40 ? 0.5 : -0.5 }), near],
    ])("stay where they land in a %s", (name, input, set) => {
      const r = slide(240, input, 30, set);
      report(name, r);
      expect(r.n).toBeGreaterThan(60);
      // Quill's sprint touches the ground for only 7 ticks, so the roll onto the toe is most of what is measured.
      expect(r.mid).toBeLessThan(id === "quill" && name === "sprint" ? 0.2 : 0.15);
    });
    it("stand still when the fighter does", () => {
      const r = slide(200, () => ({}), 60);
      report("idle", r);
      expect(r.high).toBeLessThan(0.05);
    });
    it("run on the surface of a wall", () => {
      const gaps: number[] = [];
      film(60, (t) => ({ jump: t === 2 || t === 16 }), ({ s, bone }) => {
        const f = s.fighters[0];
        if (f.move !== "wall" || f.t < 8) return;
        // How far the nearest sole is from the pillar's face, 0.5 m from its middle.
        gaps.push(Math.min(...["Toe_L", "Toe_R"].map((n) => bone(n)).map((v) => Math.hypot(v.x - 4.2, v.z + 2.7) - 0.5)));
      }, (s) => Object.assign(s.fighters[0], { x: 4.2, z: -1.6 }));
      report("wall feet", { gaps });
      expect(gaps.length).toBeGreaterThan(5);
      for (const g of gaps) expect(Math.abs(g)).toBeLessThan(id === "toll" ? 0.33 : 0.3); // longer legs
    });
  });

  describe("body", () => {
    const BONES = ["Hips", "Chest", "Head", "Forearm_L", "Forearm_R", "Thigh_L", "Thigh_R", "Shin_L", "Shin_R"];
    /** Fastest any bone turns, in degrees per tick. */
    const spin = (ticks: number, input: Parameters<typeof film>[1], set?: (s: State) => void, foe?: Parameters<typeof film>[4]) => {
      const worst = { by: 0, bone: "", t: 0, move: "" as string | null };
      const last = new Map<string, THREE.Quaternion>();
      film(ticks, input, ({ t, s, turn }) => {
        for (const n of BONES) {
          const q = turn(n);
          const by = last.has(n) ? (last.get(n)!.angleTo(q) * 180) / Math.PI : 0;
          if (by > worst.by) Object.assign(worst, { by, bone: n, t, move: s.fighters[0].move });
          last.set(n, q);
        }
      }, set, foe);
      return worst;
    };
    it("never snaps from one pose to another", () => {
      const runs = {
        "start, turn, stop": spin(200, (t) => (t < 60 ? { mx: 1 } : t < 110 ? { mx: -1 } : t < 150 ? { mz: -1, run: true } : {})),
        jump: spin(110, (t) => ({ mx: 0.7, jump: t === 20 })),
        dive: spin(110, (t) => ({ mx: 1, run: true, dodge: t === 20 })),
        dodge: spin(90, (t) => ({ mz: t < 45 ? 1 : 0, dodge: t === 20 }), (s) => {
          Object.assign(s.fighters[0], { x: 0, z: 0 });
          Object.assign(s.fighters[1], { x: 1.8, z: 0 });
        }),
        "dodge ahead": spin(60, (t) => ({ mz: t < 45 ? 1 : 0, dodge: t === 6 }), (s) => {
          Object.assign(s.fighters[0], { x: 0, z: 0 });
          Object.assign(s.fighters[1], { x: 1.8, z: 3 });
        }),
        vault: spin(80, (t) => ({ mz: -1, jump: t === 4 }), (s) => Object.assign(s.fighters[0], { x: 3.4, z: -4.9 })),
        wall: spin(110, (t) => ({ jump: t === 2 || t === 16 }), (s) => Object.assign(s.fighters[0], { x: 4.2, z: -1.6 })),
      };
      for (const [n, w] of Object.entries(runs)) report(n, w);
      for (const [n, w] of Object.entries(runs)) expect(w.by, n).toBeLessThan(n === "dodge ahead" && id === "rewind" ? 70 : ["dive", "wall", "dodge", "dodge ahead"].includes(n) ? 60 : 48); // these also tip the whole body over, and a roll springs open
    });
    it("folds forward around a blow to the stomach and recovers", () => {
      const bend: number[] = [];
      film(110, () => ({}), ({ turn }) => {
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn("Chest"));
        const hips = new THREE.Vector3(0, 1, 0).applyQuaternion(turn("Hips"));
        bend.push((up.angleTo(hips) * 180) / Math.PI);
      }, (s) => {
        Object.assign(s.fighters[0], { x: 0, z: 0 });
        Object.assign(s.fighters[1], { x: 1.3, z: 0 });
      }, (t) => ({ heavy: t === 2 }));
      const before = bend[15];
      const most = Math.max(...bend);
      report("fold", { before, most, after: bend[109] });
      expect(most).toBeGreaterThan(before + 35);
      expect(bend[109]).toBeLessThan(before + 12);
    });
  });
});

describe("Rewind's hands", () => {
  beforeAll(() => {
    who = "rewind";
  });
  it("rest on the rail while climbing", () => {
    let best = 9;
    let held = 0;
    const trace: string[] = [];
    film(60, (t) => ({ mz: -1, jump: t === 4 }), ({ s, bone }) => {
      const f = s.fighters[0];
      if (f.move !== "vault") return;
      const off = ["Hand_L", "Hand_R"].map((n) => bone(n)).map((h) => Math.hypot(h.y - TERRACE_HEIGHT - 0.1, h.z - TERRACE_Z + 0.06));
      best = Math.min(best, Math.max(...off));
      trace.push(`${f.t}:${Math.max(...off).toFixed(2)}`);
      if (Math.max(...off) < 0.05) held++;
    }, (s) => Object.assign(s.fighters[0], { x: 3.4, z: -4.9 }));
    report("rail", { best, held, trace: trace.join(" ") });
    expect(held).toBeGreaterThan(5);
  });
  it.each([["a sprint", { mx: 1, run: true }, {}], ["the terrace", { mz: 1 }, { x: 2.2, z: -6.6, y: TERRACE_HEIGHT, stoodAt: TERRACE_HEIGHT }]])("touch the ground at the end of a dive from %s", (name, dir, set) => {
    let touch = 0;
    let under = 0;
    const heights: string[] = [];
    film(70, (t) => ({ ...dir, dodge: t === 6 }), ({ s, bone }) => {
      const f = s.fighters[0];
      if (f.move !== "dive") return;
      const y = Math.min(bone("Hand_L").y, bone("Hand_R").y);
      if (f.t % 3 === 0) heights.push(`${f.t}:${y.toFixed(2)}/${bone("Head").y.toFixed(2)}/${bone("Hips").y.toFixed(2)}`);
      if (Math.abs(y - 0.05) < 0.04) touch++;
      under = Math.min(under, bone("Head").y, bone("Hips").y);
    }, (s) => Object.assign(s.fighters[0], set));
    report(`dive ${name}`, { touch, under, heights });
    expect(touch).toBeGreaterThan(3);
    expect(under).toBeGreaterThanOrEqual(0);
  });
});

describe("Quill's staff", () => {
  beforeAll(() => {
    who = "quill";
  });
  const close = (s: State) => {
    Object.assign(s.fighters[0], { x: 0, z: 0 });
    Object.assign(s.fighters[1], { x: 1.8, z: 0 });
  };
  it("stays in the left hand while on guard and through a combo", () => {
    const off: number[] = [];
    film(150, (t) => ({ light: t === 40 || t === 62 || t === 84 }), ({ t, actor }) => {
      const g = actor["grip"]!.slip();
      if (t > 20 && g.hold > 0.95) off.push(g.off);
    }, close);
    off.sort((a, b) => a - b);
    report("left hand", { n: off.length, mid: off[off.length >> 1], worst: off[off.length - 1] });
    expect(off.length).toBeGreaterThan(80);
    expect(off[off.length - 1]).toBeLessThan(0.05);
  });
  it("does not go through an opponent at arm's length", () => {
    const past: number[] = [];
    film(150, (t) => ({ light: t === 40 || t === 62 || t === 84 }), ({ t, s, actor }) => {
      const [f, foe] = s.fighters;
      const tip = actor["grip"]!.brush()[0];
      const d = Math.hypot(foe.x - f.x, foe.z - f.z);
      if (t > 20) past.push(((tip.x - f.x) * (foe.x - f.x) + (tip.z - f.z) * (foe.z - f.z)) / d - d);
    }, (s) => {
      Object.assign(s.fighters[0], { x: 0, z: 0 });
      Object.assign(s.fighters[1], { x: 1, z: 0 });
    });
    report("past the opponent", { most: Math.max(...past) });
    expect(Math.max(...past)).toBeLessThan(0.3);
  });
  it("keeps both hands on the staff while they run and stand about, and the head stays level", () => {
    for (const run of [false, true]) {
      const tip: number[] = [];
      const head: number[] = [];
      const slip: { off: number; hold: number }[] = [];
      film(180, () => ({ mx: 0.7, mz: -0.2, run }), ({ t, s, bone, actor }) => {
        if (t < 50) return;
        const f = s.fighters[0];
        if (Math.hypot(f.x, f.z) > 11) return;
        tip.push(actor["grip"]!.brush()[0].y - heightAt(f.x, f.z));
        slip.push(actor["grip"]!.slip());
        head.push(bone("Head").y - f.y);
      }, (s) => {
        Object.assign(s.fighters[0], { x: -8, z: 5 });
        Object.assign(s.fighters[1], { x: 0, z: -9 });
      });
      report(run ? "sprint" : "glide", { low: Math.min(...tip), high: Math.max(...tip), bob: Math.max(...head) - Math.min(...head) });
      expect(Math.min(...tip)).toBeGreaterThan(-0.06);
      expect(Math.max(...slip.map((x) => x.off))).toBeLessThan(0.03);
      expect(Math.min(...slip.map((x) => x.hold))).toBeGreaterThan(0.95);
      expect(Math.max(...head) - Math.min(...head)).toBeLessThan(0.035);
    }
  });
  it("stands on one spot while they vault", () => {
    const at: THREE.Vector3[] = [];
    film(60, (t) => ({ mz: -1, jump: t === 4 }), ({ s, actor }) => {
      const f = s.fighters[0];
      if (f.move === "vault" && f.t >= 5 && f.t <= 9) at.push(actor["grip"]!.butt());
    }, (s) => Object.assign(s.fighters[0], { x: 3.4, z: -4.9 }));
    const drift = Math.max(...at.map((p) => p.distanceTo(at[0])));
    report("vault", { n: at.length, drift, y: at.map((p) => p.y) });
    expect(at.length).toBeGreaterThan(4);
    expect(drift).toBeLessThan(0.12);
  });
  it("turns with the whole body once round in a dodge, and ends facing the opponent", () => {
    let turned = 0;
    let last: number | null = null;
    let end = 9;
    film(60, (t) => ({ mz: 1, dodge: t === 20 }), ({ s, turn }) => {
      const way = new THREE.Vector3(0, 0, 1).applyQuaternion(turn("Hips"));
      const a = Math.atan2(way.x, way.z);
      const f = s.fighters[0];
      if (f.move === "dodge" && last !== null) turned += Math.atan2(Math.sin(a - last), Math.cos(a - last));
      if (f.move === "dodge") end = Math.abs(Math.atan2(Math.sin(a - f.facing), Math.cos(a - f.facing)));
      last = a;
    }, close);
    report("spin", { turned, end });
    expect(turned).toBeGreaterThan(5.2);
    expect(end).toBeLessThan(1.2);
  });
});

describe("Toll", () => {
  beforeAll(() => {
    who = "toll";
  });
  const close = (s: State) => {
    Object.assign(s.fighters[0], { x: 0, z: 0 });
    Object.assign(s.fighters[1], { x: 1.8, z: 0 });
  };
  /** From the middle of the hanging bell to the line from hips to head. */
  const room = (bone: Sample["bone"], actor: FighterActor) => {
    const bell = actor.root.getObjectByName("Bell")!;
    const mid = new THREE.Vector3(0, 0.29, 0).applyMatrix4(bell.matrixWorld);
    const on = new THREE.Line3(bone("Hips"), bone("Head")).closestPointToPoint(mid, true, new THREE.Vector3());
    return { away: on.distanceTo(mid), mid };
  };
  it("goes straight through a dodge: no roll, no spin, left shoulder first", () => {
    let tip = 0;
    const lead: number[] = [];
    film(60, (t) => ({ mz: 1, dodge: t === 6 }), ({ s, bone, turn }) => {
      const f = s.fighters[0];
      if (f.move !== "dodge") return;
      tip = Math.max(tip, new THREE.Vector3(0, 1, 0).applyQuaternion(turn("Hips")).angleTo(new THREE.Vector3(0, 1, 0)));
      const speed = Math.hypot(f.vx, f.vz);
      if (f.t > 6 && f.t < 16) lead.push(bone("UpperArm_L").sub(bone("UpperArm_R")).dot(new THREE.Vector3(f.vx, 0, f.vz)) / speed);
    }, (s) => {
      Object.assign(s.fighters[0], { x: 0, z: 0 });
      Object.assign(s.fighters[1], { x: 1.8, z: 3 });
    });
    report("ram", { tip, lead });
    expect(tip).toBeLessThan(0.9);
    expect(lead.length).toBeGreaterThan(5);
    expect(Math.min(...lead)).toBeGreaterThan(0.12);
  });
  it("puts the free hand on the rail while climbing", () => {
    let held = 0;
    const off: number[] = [];
    film(60, (t) => ({ mz: -1, jump: t === 4 }), ({ s, bone }) => {
      if (s.fighters[0].move !== "vault") return;
      const h = bone("Hand_L");
      off.push(Math.hypot(h.y - TERRACE_HEIGHT - 0.1, h.z - TERRACE_Z + 0.06));
      if (off[off.length - 1] < 0.05) held++;
    }, (s) => Object.assign(s.fighters[0], { x: 3.4, z: -4.9 }));
    report("rail", { held, off });
    expect(held).toBeGreaterThan(5);
  });
  it.each<[string, Parameters<typeof film>[1], ((s: State) => void)?]>([
    ["stopping from a sprint", (t) => (t < 70 ? { mx: 1, run: true } : {})],
    ["turning back", (t) => ({ mx: t % 90 < 45 ? 1 : -1 })],
    ["a combo and a heavy", (t) => ({ light: t === 20 || t === 42 || t === 64, heavy: t === 110 }), close],
    ["a jump", (t) => ({ mx: 0.7, jump: t === 20 })],
  ])("the bell swings but stays out of the body and the ground: %s", (name, input, set) => {
    let least = 9;
    let low = 9;
    let far = 0;
    film(170, input, ({ t, s, bone, actor }) => {
      if (t < 10) return;
      const r = room(bone, actor);
      least = Math.min(least, r.away);
      low = Math.min(low, r.mid.y - heightAt(s.fighters[0].x, s.fighters[0].z));
      const down = new THREE.Vector3(0, -1, 0);
      far = Math.max(far, (new THREE.Vector3().setFromMatrixColumn(actor.root.getObjectByName("Bell")!.matrixWorld, 1).angleTo(down) * 180) / Math.PI);
    }, set);
    report(name, { least, low, far });
    expect(least).toBeGreaterThan(0.3);
    expect(low).toBeGreaterThan(0.15);
    expect(far).toBeGreaterThan(8);
  });
  it("raises dust once for every step", () => {
    let n = 0;
    film(180, (t) => circle(t, 0.022), ({ actor, s }) => {
      const f = s.fighters[0];
      n += actor.stamps({ move: f.move, t: f.t, combo: f.combo, facing: f.facing, vx: f.vx, vy: f.vy, vz: f.vz, hp: 100, stunned: false, tossed: null, down: false, rewinding: false, gap: 9 }).length;
    });
    report("dust", { n });
    expect(n).toBeGreaterThan(7);
    expect(n).toBeLessThan(16);
  });
});
