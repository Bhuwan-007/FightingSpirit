import { describe, expect, it } from "vitest";
import { BOT_STYLES, createBot, think } from "./bot";
import { CURSE_GRADES, CURSE_IDS, CURSES, MAULS, ofGrade } from "./curses";
import { earn, FAIR, FULL, LEVELS, levelAt, NO_TALLY } from "./progress";
import { createProwler, prowl } from "./prowl";
import { READY } from "./custom";
import { createMatch, NO_INPUT, step, type Input, type State } from "./sim";

const start = (s: State) => { while (s.phase !== "fight") step(s, [NO_INPUT, NO_INPUT]); return s; };
const put = (s: State, gap: number) => {
  Object.assign(s.fighters[0], { x: -gap / 2, z: 2, facing: Math.PI / 2 });
  Object.assign(s.fighters[1], { x: gap / 2, z: 2, facing: -Math.PI / 2 });
  return s;
};
const run = (s: State, n: number, mine: (t: number) => Partial<Input> = () => ({}), theirs: (t: number) => Partial<Input> = () => ({})) => {
  const kinds: string[] = [];
  for (let t = 0; t < n; t++) {
    step(s, [{ ...NO_INPUT, ...mine(t) }, { ...NO_INPUT, ...theirs(t) }]);
    kinds.push(...s.events.map((e) => e.kind));
  }
  return kinds;
};

describe("levels", () => {
  it("opens the technique at 100 points and the domain at 600", () => {
    expect([0, 99, 100, 250, 599, 600, 900].map(levelAt)).toEqual([0, 0, 1, 2, 2, 3, 4]);
  });
  it("takes about five matches to open a technique", () => {
    const usual = earn(0, true, { parry: 2, slip: 2, flash: 1 }, null).points;
    expect(100 / usual).toBeGreaterThan(4);
    expect(100 / usual).toBeLessThan(7);
  });
  it("pays more for strong curses and less for weak ones", () => {
    expect(earn(0, true, NO_TALLY, 2).points).toBeGreaterThan(earn(2, true, NO_TALLY, 2).points);
    expect(earn(6, true, NO_TALLY, 4).points).toBeLessThan(earn(0, true, NO_TALLY, 4).points);
    expect(earn(6, false, NO_TALLY, 4).points).toBeGreaterThan(0);
  });
  it("keeps control under the level's ceiling, so a beginner has no technique", () => {
    const s = put(start(createMatch(READY[0], null, 60, { levels: [LEVELS[0], LEVELS[0]] })), 6);
    run(s, 900, () => ({ focus: true, tech: true }));
    expect(s.fighters[0].control).toBe(LEVELS[0].cap);
    expect(s.fighters[0].uses).toBe(0);
  });
  it("lets a beginner's blows grow by a tenth", () => {
    const hurt = (control: number) => {
      const s = put(start(createMatch(null, null, control, { levels: [LEVELS[0], LEVELS[0]] })), 1.2);
      run(s, 30, (t) => ({ light: t === 0 }));
      return 100 - s.fighters[1].hp;
    };
    expect(hurt(0)).toBeCloseTo(4);
    expect(hurt(24)).toBeCloseTo(4.4);
  });
});

describe("curses", () => {
  it("has at least two of every grade, each with blows that exist", () => {
    for (const g of CURSE_GRADES) expect(ofGrade(g.grade).length).toBeGreaterThanOrEqual(2);
    for (const id of CURSE_IDS) for (const m of CURSES[id].mauls) expect(MAULS[m]).toBeDefined();
  });
  it.each(CURSE_IDS)("%s hurts someone who stands still, with every blow", (id) => {
    for (const m of CURSES[id].mauls) {
      const s = start(createMatch(null, null, 0, { curse: id }));
      put(s, Math.max(1.5, MAULS[m].near + 0.3, Math.min(MAULS[m].far - 0.6, 5)));
      run(s, 150, () => ({}), (t) => (t === 0 ? { maul: m } : {}));
      expect(s.fighters[0].hp, MAULS[m].name).toBeLessThan(100);
    }
  });
  it("can be parried, which leaves it open", () => {
    const s = put(start(createMatch(null, null, 0, { curse: "overtime" })), 1.8);
    const seen = run(s, MAULS[7].windup + 12, (t) => ({ parry: t === MAULS[7].windup - 4 }), (t) => (t === 0 ? { maul: 7 } : {}));
    expect(seen).toContain("parry");
    expect(s.fighters[1].stun).toBeGreaterThan(0);
    expect(s.fighters[0].tally.parry).toBe(1);
  });
  it("shrugs off light hits when it is big, but not when it is small", () => {
    const staggers = (curse: "overtime" | "fret") => {
      const s = put(start(createMatch(null, null, 0, { curse })), 1.4);
      run(s, 14, (t) => ({ light: t === 0 }));
      expect(s.fighters[1].hp).toBeLessThan(CURSES[curse].hp);
      return s.fighters[1].stun > 0;
    };
    expect(staggers("fret")).toBe(true);
    expect(staggers("overtime")).toBe(false);
  });
  it("stops its shots with cover, and lets a roll pass through them", () => {
    const s = put(start(createMatch(null, null, 0, { curse: "mutter" })), 5);
    const eta = MAULS[1].windup + Math.round((4 / 8) * 60);
    run(s, 200, (t) => ({ dodge: t === eta - 6, mz: 1 }), (t) => (t === 0 ? { maul: 1 } : {}));
    expect(s.fighters[0].hp).toBe(100);
    expect(s.shots).toHaveLength(0);
  });
  it("opens its domain, and is stopped by a hit during the sign", () => {
    const open = (hit: boolean) => {
      const s = put(start(createMatch(null, null, 0, { curse: "stillwater" })), 1.6);
      s.fighters[1].energy = 100;
      return run(s, 60, (t) => ({ light: hit && t === 2 }), (t) => ({ domain: t === 0 }));
    };
    expect(open(false)).toContain("domain");
    expect(open(true)).toContain("cancelled");
  });
  it("answers a domain with its own, as a bot does", () => {
    const shrine = READY.find((t) => t.id === "dismantle")!;
    const clashes = (curse: boolean) => {
      let n = 0;
      for (let i = 0; i < 20; i++) {
        const s = put(start(createMatch(shrine, curse ? null : shrine, 100, curse ? { curse: "stillwater" } : undefined)), 9);
        for (const f of s.fighters) f.energy = 100;
        const [p, b] = [createProwler(i * 31 + 5), createBot("patient", i * 31 + 5)];
        let met = false;
        for (let t = 0; t < 200; t++) {
          step(s, [{ ...NO_INPUT, domain: t === 0 }, curse ? prowl(p, s, 1) : think(b, s, 1)]);
          met ||= !!s.clash;
        }
        if (met) n++;
      }
      return n;
    };
    expect(clashes(true)).toBeGreaterThan(8);
    expect(clashes(false)).toBeGreaterThan(8);
  });
  it("ends after one round, and wins if it is still there when time is up", () => {
    const s = start(createMatch(null, null, 0, { curse: "fret" }));
    s.clock = 2;
    run(s, 400);
    expect(s.phase).toBe("matchEnd");
    expect(s.roundWinner).toBe(1);
  });
  it("fights the same way from the same seed", () => {
    const play = () => {
      const s = createMatch(null, null, 0, { curse: "grievance" });
      const [a, b] = [createBot("patient", 4), createProwler(9)];
      for (let i = 0; i < 1500; i++) step(s, [think(a, s, 0), prowl(b, s, 1)]);
      return JSON.stringify([s.fighters[0].x, s.fighters[0].hp, s.fighters[1].hp, s.tick]);
    };
    expect(play()).toBe(play());
  });
});

describe("difficulty", () => {
  // A bot of the level each grade is meant for. It should win more often than not, but not always.
  it("rises from grade to grade", { timeout: 120_000 }, () => {
    const N = 60;
    const rate = (id: (typeof CURSE_IDS)[number], level: number) => {
      let won = 0, ticks = 0, opened = 0;
      for (let i = 0; i < N; i++) {
        const s = createMatch(READY[0], null, 0, { curse: id, levels: [LEVELS[level], FULL] });
        const [a, b] = [createBot(BOT_STYLES[i % 3].id, i * 7919 + 13), createProwler(i * 104729 + 7)];
        while (s.phase !== "matchEnd") {
          step(s, [think(a, s, 0), prowl(b, s, 1)]);
          ticks++;
          for (const e of s.events) if (e.kind === "domain" && e.side === 1 && e.state === "open") opened++;
        }
        if (s.fighters[0].wins) won++;
      }
      return { won: won / N, s: ticks / N / 60, opened: opened / N };
    };
    const table = CURSE_IDS.map((id) => ({ id, grade: CURSES[id].grade, fair: rate(id, FAIR[CURSES[id].grade]), raw: rate(id, 0) }));
    for (const t of table) console.log(`${t.id.padEnd(11)} grade ${t.grade}  fair level: ${Math.round(t.fair.won * 100)}% in ${t.fair.s.toFixed(0)}s, domains ${t.fair.opened.toFixed(2)}   beginner: ${Math.round(t.raw.won * 100)}%`);
    for (const t of table) {
      expect(t.fair.won, t.id).toBeGreaterThan(0.35);
    }
    const mean = (g: number) => table.filter((t) => t.grade === g).reduce((n, t) => n + t.raw.won, 0) / 2;
    expect(mean(4)).toBeGreaterThan(mean(2));
    expect(mean(2)).toBeGreaterThan(mean(0));
  });
});
