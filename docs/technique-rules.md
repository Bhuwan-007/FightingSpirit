# Technique rules, version 0.3

**Section 9 is what the game does today**, including the technique creator at `/arena`. Sections 2 to 8 are the full plan; where the two differ, section 9 is right. All numbers are starting guesses to be changed by playtesting.

**Fixed decisions**
- No AI service is used. Players turn their own ideas into rules.
- Name, story, colours, shapes and symbols are free. What a technique *does* must use the pieces below.
- Ideas that don't fit are marked **Unforged**. They can be debated but not played.

## 1. The fight

| Setting | Value |
| --- | --- |
| Match | Best of 3 rounds, 90s each; more health wins if time runs out |
| Health | 100 |
| Energy | Starts at 50, holds 100, refills 3 per second |
| Arena | Circle, 12 m radius, mirrored left to right. Rebuilt every round |
| High ground | A 1.2 m terrace at the back with three stairways. Attacks do not reach between floor and terrace |
| Cover | Pillars (18 health) and urns (8) block attacks until broken. The blow that breaks one carries on through it. Two stones never break |
| Slams | A finisher or heavy attack that knocks you into a pillar or urn deals 6 more and breaks it. A stone, a ledge or a fall off the terrace deals 4 |
| Basic combo | 3 hits: 4, 4 and 6 damage |
| Heavy attack | 12 damage, slow windup; pushes through light hits but not a combo finisher or another heavy |
| Launcher | Heavy during a light combo. 5 damage and sends them up. Once per string |
| Air combo | 3, 3 and 6 damage; the last hit spikes them down for 3 more. Heavy instead blasts them away for 6 |
| Chase | Dodge while they are flying back: a rush that hits for 5 and lets the string go on. Once per string; uses the dodge cooldown |
| Parry | The first 0.2s of a 0.53s stance. Takes no damage, staggers the attacker for 0.6s and gives 10 energy. A miss has a 0.8s cooldown. It is the only answer to a chase |
| Strings | From the 4th hit in a string, hits deal 60% damage. A string ends when the target is back in control |
| Being hit | Every blow has its own reaction and pushes the target back about 0.4 m or more |
| How techniques see these | A launcher counts as a heavy attack and an air combo as a light one. Chases and parries never count as repeats |
| Moving | Jog at 6 m/s, or hold sprint for 8.6. Within 3.4 m of the opponent you keep facing them and step sideways or back at 3.6; going straight in stays at 6. X switches to a 1.9 m/s walk. Speed builds up over about a tenth of a second instead of starting at once |
| Jump | A short crouch, then about 1.4 m up with a moment of hang time at the top. A light attack works in the air; a heavy one waits for the ground. Landing slows you for 0.2s unless you act |
| Climb | Jump or sprint into the terrace: hands on the rail and over, 0.43s. You can be hit while climbing |
| Wall run | Jump again beside a pillar, a rock or Closing World's edge: two steps up it, then a backflip away. Once per jump |
| Dodge | A roll the way you are going, or a hop when that is backwards. 0.35s, untouchable for the first 0.2s, 1s cooldown |
| Dive | A dodge from a sprint, from the air, over an urn or off the terrace. Goes further than a roll but takes 0.67s. Same safe time and cooldown, and it counts as a dodge |
| Loadout | One technique per player |

## 2. How a technique is written

> **When** [trigger], **do** [effect] **to** [me, them or both] **for** [time], **but** [vow]. **It breaks if** [counter].

- A technique has 1 to 3 sentences.
- Its final price must be **60 or less**.
- Each sentence spends energy equal to its own price *before* vows. Without enough energy, it doesn't fire.
- Each sentence has a 6s cooldown and can never trigger itself.
- Vows make a technique easier to fit in the budget. They don't reduce its energy cost.

## 3. The 40 pieces

### Triggers (11)
Harder triggers make a sentence cheaper.

| Trigger | When... | Price multiplier |
| --- | --- | --- |
| Press | I press the technique button | ×1 |
| Charge | I hold still and charge for 1.5s | ×0.8 |
| Three hits | I land 3 hits without being hit | ×0.7 |
| Pattern | the opponent uses the same move 3 times in a row (a full basic combo counts as one move) | ×0.7 |
| Dodge | the opponent dodges | ×0.8 |
| Last stand | I fall below 30 health (fires once per round) | ×0.6 |
| Trespass | someone enters my marked ground or portal | ×0.8 |
| Call | I win a guess, coin flip or bluff | ×0.6 |
| Write | I finish typing a line (at least 12 letters) | ×0.6 |
| Offer | the opponent answers my deal or accusation | ×0.6 |
| Link | my previous sentence runs its full length | ×0.7 |

### Effects (16)

| Effect | Price | Limit |
| --- | --- | --- |
| Damage, at once, delayed or spread out | 1 per point | 25 per use |
| Protect: heal or shield | 1.5 per point | 20 per use |
| Push or pull | 10 | 5 m |
| Speed up or slow down by 30% | 15 | 10s |
| Stun | 30 per second | 1s |
| Reshape the arena: shrink it or flatten it to 2D | 25 | 10s, never under 4 m radius |
| Change terrain: walls, flood, split ground | 20 | 10s |
| Mark a 3 m patch of ground | 10 | 10s, 2 at once |
| Open a pair of linked doors | 20 | 10s |
| Summon a helper: 20 health, 4 damage a hit | 25 | 10s, 1 at once |
| Echo: a ghost repeats my last 4s | 25 | 4s, half damage |
| Seal one of their skills (never walking) | 20 | 4s |
| Copy their last move and use it once | 25 | one use, held 10s |
| Screen trick: hidden HUD, fake copies, fake menu, flipped controls | 10 | 5s; flipped controls or fake menu 2s |
| Rule: ban one action; breaking it costs 8 health | 20 | 10s, 1 at once |
| Win seal: three standing seals win the round | 80 | see "Kill-all techniques" |

Protect also has a shared limit of 30 health restored per round.

Speed, arena, terrain, ground, door, summon, seal, screen and rule effects are also multiplied by time: **×0.7** up to 3s, **×1** up to 5s and **×1.5** up to 10s.

### Vows (8)
Discounts add up, to a maximum of **35%**.

| Vow | Promise | Discount | Allowed when |
| --- | --- | --- | --- |
| Rooted | I cannot dodge while the effect lasts | 15% | effect lasts 3s or more |
| Heavy | I am 30% slower while the effect lasts or a win seal stands | 10% | effect lasts 3s or more, or is a Win seal |
| Blood price | Each use costs me 10 health | 15% | cannot reduce me below 1 |
| Shared fate | The effect hits me as well | 15% | effect must be able to harm me |
| Telegraph | A bright 1s warning before it starts | 10% | not with Charge or Write |
| Backfire | If it fails, my attacks lock for 3s | 15% | needs Call or Offer |
| Weak hands | My basic attacks deal half damage all match | 20% | not with Three hits |
| One chance | Usable once per round | 20% | not with Win seal or Last stand |

### Counters (5)
Every effect lasting 3s or more needs a counter. Counters give no discount. A Trespass sentence ends with the ground or door that triggers it.

| Counter | The effect ends if... |
| --- | --- |
| Two hits | the caster is hit twice |
| Break it | the object (20 health) is destroyed |
| Escape | the opponent leaves the area or touches the exit marker |
| Interrupt | the caster is hit while preparing |
| Outplay | the opponent does the named answer (shown on the technique card) |

## 4. Working out a price

1. Add up the effects, including their time multipliers.
2. Multiply by the trigger and round. This is the sentence's price and energy cost.
3. Add the sentences together, then subtract the vow discount.

**Example: Last Square Metre**
- Shrink the arena for 10s after three hits: 25 × 1.5 × 0.7 = **26**
- Place a win seal when it finishes: 80 × 0.7 = **56**
- Total 82, minus 35% for its vows (they add up to 40%, so the cap applies) = **53**, which fits.

## 5. Limits no technique can break

- One technique can deal at most 40 damage in any 5s.
- After a stun, the target can't be stunned again for 4s.
- Walking can never be sealed or banned. Dodging can be banned by a Rule, but not sealed.
- Every attack is visible for at least 0.3s before it hits.
- At most two sentences from one player can be active at once.
- Screen tricks never cover the whole screen, flash more than 3 times a second, or imitate the browser or computer. The fake menu always looks like part of the game.

### Kill-all techniques
- Three standing win seals win the round.
- Each seal is visible to both players, has 20 health and can be destroyed.
- Seals must be placed at least 8s apart, and the third can't land before 30s.
- A seal disappears when the round ends.

## 6. Mechanics between players

- **Offer:** the deal is shown for 3s. No answer means "refuse". Both answers must do something.
- **Accusation:** chosen from facts the game records, such as "you dodged more than five times". They confess or deny, and the record decides. Silence counts as a confession.
- **Call:** a coin flip, a hidden choice or a bluff. The server decides the result, never a player's computer.
- **Write:** lines use a known word list with suggestions. Any hit deletes the current line.

## 7. Approval

1. **Price and limits:** checked instantly.
2. **Copy check:** the same triggers, effects and targets as an existing technique make it a "variant" that credits the original.
3. **JJK check:** a blocked-name list plus player reports. A person decides on reports.
4. **Bot fights:** 300 simulated fights against three scripted styles (rusher, keep-away and patient).

| Bot result | Decision |
| --- | --- |
| Wins 35–65% | Approved |
| Wins under 35% | Allowed, with a "weak" warning |
| Wins over 65% | Sent back to be changed |
| Opponent unable to act over 25% of the time | Sent back to be changed |

Bots can't be bluffed properly. Techniques using Call, Offer or Screen trick also need 10 matches between people before they can be ranked.

Piece prices can later move by up to 10% a week using real match results. A technique pushed over budget must be edited before its next ranked match.

## 8. Unforged ideas and debates

- An Unforged idea is plain text plus a drawing. Players vote on which missing piece should be added next.
- **Two playable techniques:** both sides make a claim, spectators predict the winner, then a best-of-five duel or 100 bot fights settles it. Correct predictions earn points.
- **Any Unforged technique:** nothing can be simulated, so spectators vote on the better argument. Friends of either side can't vote, and it earns fewer points.
- Fighting rank and debating rank stay separate.

## 9. What the creator can build today

A technique is **one sentence**: one trigger, 1 to 3 effects that happen together, and optional vows. Its price must be **40 or less** after vows. The energy cost is the price *before* vows, and it has a 6s cooldown. The budget dropped from 60 because at 60 nobody needed a vow.

| Piece | Available now |
| --- | --- |
| Triggers | Press ×1, Charge ×0.8, Three hits ×0.7, Pattern ×0.7, Dodge ×0.8, Last stand ×0.6 |
| Damage | 5 to 20. 2 per point, plus 8 |
| Blow away, Drag in | 10 each |
| Stun | 0.3 to 1s. 3 per tenth of a second |
| Slow, Speed up | 15 each |
| Seal a move, Forbid a move | 20 each |
| Heal, Shield | 5 to 15. 2.5 per point. Together at most 20 health a round. A shield fades after 5s |
| Ghost, Shrink the arena | 25 each |
| Scramble the screen | 10 |
| How it reaches them | Around me ×0.9, Straight line ×1, Under them ×1.1, Everywhere ×1.4. Each lands after a delay, so it can be avoided |
| Vows | Rooted 15%, Heavy 10%, Blood price 15%, Telegraph 10%, Weak hands 20% (a quarter less damage), One chance 20%. At most 35% |

Effects that last are also multiplied by time, as in section 3.

**Looks** are free and never change the rules. Up to 8 layers in any order. Each layer is a built-in shape, a typed word or the player's own drawing, with its own colours, place, movement, timing, count and size. A technique can also replace the sky and ground while it is active.

**Lines** are up to 80 letters: one the first time it is used each round, one after winning a round. The camera cuts to the speaker's face. Either player can skip it.

**Bot test:** 240 fights, run in the player's browser. Over 65% is marked too strong. Nothing blocks it from being played yet, because there is no ranked play.

**Not built yet:** more than one sentence, Call, Write, Offer, Trespass and Link triggers, terrain, marked ground, doors, helpers, copying a move, win seals, the Shared fate and Backfire vows, and the copy check.

### Results
900 bot fights each, against the other techniques.

| Technique | Price | Wins |
| --- | --- | --- |
| Closing World | 22 | 33% |
| Yesterday's Body | 25 | 53% |
| Guilty Step | 21 | 53% |
| Broken HUD | 10 | 64% |
| Last Candle | 37 | 47% |
| Drowned Bell | 37 | 28% |
| Red Interest | 39 | 47% |
| Marionette Hour | 38 | 53% |
| Quiet Kingdom | 29 | 53% |
| No Room Left | 34 | 28% |

Drowned Bell, No Room Left and Closing World are on the weak side. Plain ranged damage is on the strong side: a simple straight-line or whole-arena hit wins about 70% whatever its size, so those need another price change before ranked play.

## 10. What testing must answer

- Is a 40-point budget right for people, not just bots?
- Do players enjoy building sentences, or do they need more ready-made examples?
- Are win seals exciting, or do they make matches too defensive?
- Can a new player understand the opponent's technique within 5 seconds?
