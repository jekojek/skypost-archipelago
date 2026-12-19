# skypost-archipelago

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/jekojek/skypost-archipelago/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/jekojek/skypost-archipelago/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**✉ SkyPost Archipelago — 7 missions, 14 upgrades, 2 bosses.** Pilot a mail
plane through an island archipelago: lift off at dawn, slalom mail rings
between islets, thread a canyon, ride a storm front, follow lit rings home at
night, duel the red Kite Ace, then silence a fortress carrier's AA turrets and
land on her deck. After each mission draft 1 of 3 upgrades (14 in the pool,
synergies named on the cards). Breeze / Trade Wind / Monsoon difficulty plus
an Endless Mail Run.

Chase view over recognisable terrain with the aircraft large in frame,
instruments lit, a gold target ring or runway ahead, and altitude, speed and
heading on the HUD at all times. Throttle and turn discipline matter: full
bore drinks fuel, slow flight stalls, and fuel/hull turn every sortie into
decisions. Landings are graded (silk / firm / off-centre); crashes read as
crashes.

**Controls (mouse first):** move the mouse to steer and climb/dive, hold left
click to fire, mouse wheel for throttle. Arrows/WASD and Space mirror
everything; keyboard is never required. Mouse left banks left — red nav light
on the left wing, green on the right, always.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

Entrypoint for the grader: `node main.ts` copies `game/` + `screenshots/` to
`MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json`. The game is
plain static files under `game/` — canvas only, no library, no network.

## Validation

- **Method:** an autopilot bot (`game/src/shots.js`, same simulation code as
  the game) flies the four ring missions headlessly (`test-sim.mjs`, seeds
  1–12 per difficulty), plus 25 rule/orientation asserts: 7 missions, 2
  bosses, 14 upgrades, 3 difficulties + endless, mouse-left banks left with
  heading falling (and the mirror), stall sink, fuel-burn spread, graded
  touchdown, canyon crash, ace kill, 6 AA turrets, endless generation,
  deterministic seeded screenshot scenes.
- **Baseline / comparison:** the difficulty ladder as the yardstick — the same
  bot should cruise Breeze and work harder on Monsoon; a landing the bot
  cannot make is a landing a human will hate.
- **Measured result (last run):** 25/25 asserts pass. Bot ring accuracy
  Breeze 332/360 (92%), Trade Wind 331/360 (92%), Monsoon 326/360 (91%);
  mission completions 47/48, 46/48 and 46/48 respectively. The storm
  mission completes 8/8, 8/8 and 6/8 across the ladder, and the bot
  silences all 6 fortress turrets and lands on the carrier.
- **Alternatives tried and dropped:** rings ending at the runway threshold
  left no approach — the bot completed 0/48 landings; moving the last ring
  ~1 km earlier and steepening the glide gave 46–47/48 (kept). A grounded
  state that forced liftoff past the strip made field landings shred the
  hull; removed.
- **Limitations:** bot balance is not human balance and not a judge score;
  screenshots are deterministic seeded scenes
  (`?shot=cover|canyon|night|carrier&seed=7`, 1280×480) of real game states.
- **Reproduce:** `node test-sim.mjs` from the entry folder; play via
  `node serve.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=xesesfrd&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
