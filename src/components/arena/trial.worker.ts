import type { Technique } from "@/game/techniques";
import { TRIAL_FIGHTS, trialFight } from "@/game/trial";

self.onmessage = (e: MessageEvent<Technique>) => {
  let won = 0;
  for (let i = 0; i < TRIAL_FIGHTS; i++) {
    if (trialFight(e.data, i)) won++;
    if (i % 8 === 7 || i === TRIAL_FIGHTS - 1) self.postMessage({ done: i + 1, won });
  }
};
