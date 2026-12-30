import { expect, it } from "vitest";
import { BOT_STYLES, createBot, think } from "../bot";
import { createMatch, step, TPS } from "../sim";
import { TECHNIQUES } from "../techniques";

it("the arena gets used, and nobody can hide in it", { timeout: 60_000 }, () => {
  const n = 300;
  let rounds = 0, ticks = 0, high = 0, slams = 0, breaks = 0, timeouts = 0;
  for (let i = 0; i < n; i++) {
    const s = createMatch(TECHNIQUES[i % 4], TECHNIQUES[(i >> 2) % 4]);
    const bots = [createBot(BOT_STYLES[i % 3].id, i * 31 + 7), createBot(BOT_STYLES[Math.floor(i / 3) % 3].id, i * 57 + 11)];
    while (s.phase !== "matchEnd" && s.tick < 60 * TPS * 20) {
      step(s, [think(bots[0], s, 0), think(bots[1], s, 1)]);
      if (s.phase === "fight") { ticks++; if (s.fighters.some((f) => f.y > 1)) high++; }
      for (const e of s.events) {
        if (e.kind === "slam") slams++;
        if (e.kind === "propBreak") breaks++;
        if (e.kind === "roundEnd") { rounds++; if (e.timeout) timeouts++; }
      }
    }
  }
  console.log(`Arena use | on the terrace: ${Math.round((100 * high) / ticks)}%   slams/round: ${(slams / rounds).toFixed(2)}   breaks/round: ${(breaks / rounds).toFixed(2)}   timeouts: ${((100 * timeouts) / rounds).toFixed(1)}%`);
  expect(high / ticks).toBeGreaterThan(0.05);
  expect(slams).toBeGreaterThan(0);
  expect(timeouts / rounds).toBeLessThan(0.05);
});
