// Bot-versus-bot fights. Run with: npm run balance
// Each technique has its own test file so they are measured in parallel.
import { expect, it } from "vitest";
import { BOT_STYLES, createBot, think } from "../bot";
import { createMatch, step, TPS, type Side } from "../sim";
import { READY } from "../custom";
import { TECHNIQUES, type Technique } from "../techniques";

function fight(a: Technique | null, b: Technique | null, styleA: number, styleB: number, seed: number) {
  const s = createMatch(a, b);
  const bots = [createBot(BOT_STYLES[styleA].id, seed), createBot(BOT_STYLES[styleB].id, seed ^ 0x5bd1e995)];
  let ticks = 0, casts = 0, broken = 0, timeouts = 0;
  const wins: [number, number] = [0, 0];
  while (s.phase !== "matchEnd" && s.tick < 60 * TPS * 20) {
    step(s, [think(bots[0], s, 0), think(bots[1], s, 1)]);
    if (s.phase === "fight") ticks++;
    for (const e of s.events) {
      if (e.kind === "cast" && e.side === 0) casts++;
      if (e.kind === "broken" && e.side === 0) broken++;
      if (e.kind === "roundEnd" && e.timeout) timeouts++;
    }
  }
  for (const side of [0, 1] as Side[]) wins[side] = s.fighters[side].wins;
  return { won: wins[0] > wins[1], rounds: s.round, ticks, casts, broken, timeouts };
}

export function series(a: Technique | null, foes: (Technique | null)[], n: number) {
  const t = { won: 0, rounds: 0, ticks: 0, casts: 0, broken: 0, timeouts: 0 };
  for (let i = 0; i < n; i++) {
    const r = fight(a, foes[i % foes.length], i % 3, Math.floor(i / 3) % 3, i * 7919 + 13);
    t.won += r.won ? 1 : 0;
    t.rounds += r.rounds; t.ticks += r.ticks; t.casts += r.casts; t.broken += r.broken; t.timeouts += r.timeouts;
  }
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return {
    winRate: t.won / n,
    row: {
      wins: pct(t.won / n), "round (s)": +(t.ticks / t.rounds / TPS).toFixed(1),
      "casts/round": +(t.casts / t.rounds).toFixed(2), "broken": pct(t.broken / Math.max(1, t.casts)),
      timeouts: pct(t.timeouts / t.rounds),
    },
  };
}

const FIGHTS = 900;
const show = (label: string, row: object) =>
  console.log(label + " | " + Object.entries(row).map(([k, v]) => `${k}: ${v}`).join("   "));

export function measure(id: string) {
  const t = READY.find((x) => x.id === id)!;
  it(`${t.name} is not dominant`, { timeout: 120_000 }, () => {
    show(`${t.name} vs no technique`, series(t, [null], FIGHTS).row);
    const field = series(t, TECHNIQUES.filter((o) => o.id !== id), FIGHTS);
    show(`${t.name} vs the other techniques`, field.row);
    // Approval band from docs/technique-rules.md: weak is allowed, dominant is not.
    expect(field.winRate).toBeLessThanOrEqual(0.65);
  });
}

export function measureBaseline() {
  it("neither side has an advantage", { timeout: 120_000 }, () => {
    const base = series(null, [null], FIGHTS);
    show("No techniques", base.row);
    expect(Math.abs(base.winRate - 0.5)).toBeLessThan(0.06);
  });
}
