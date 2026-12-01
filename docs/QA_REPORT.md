# Vaelora QA report: combat, level transitions, save/load

**Status (fix pass 1):** B1, B2, M1 to M7 and m1 to m12, m14, m15, m17, m18, m20 are fixed and
re-verified with the scripts in `tools/qa/` (0 of 3,000 seeds with an unreachable stair, exit or
leaking gate; textures stable across transitions; no wall wedging in 45,000 fuzz frames). Still open:
m13 (enemy pathfinding and line of sight), m16 (gamepad menus), m19 (simultaneous boss and hero
death), and the design gaps at the end.

The report below is the original finding list. Nothing in `src/` was changed while it was written. Every item marked **Confirmed** was reproduced in
the running game (headless Chromium) or by fuzzing the real generator; items marked **Static** come
from reading the code and were not executed.

## How it was tested

There were no automated tests in the repo (no test script, no test files, no CI). What was run:

| Check | Result |
|---|---|
| `npx vite build` | Passes. One warning: single 643 kB JS chunk. |
| Boot smoke, 12 entry points (title, town, dungeon, boss, arena, 4 interiors, pause, inventory, perk) | All boot, no console errors. |
| Generator fuzz, 3,000 seeds (`tools/qa/genfuzz.mjs`, `gendiag.mjs`) | Found B1, B2, M4. |
| Playwright probes against `window.__game` (`tools/qa/t_core.mjs`, `t_more.mjs`, `t_stuck.mjs`) | Found M1, M2, M3, M5, M6, M7 and several minors. |
| Collision fuzz: 9,000 frames of random walking and dashing in 5 scenes | Hero wedged into walls in tavern, forge and town. |
| Autopilot soak, 2 seeds x 45 s | No exceptions, no NaN positions. |

Re-run with `sh tools/serve.sh`, then `node tools/qa/genfuzz.mjs` and `node tools/qa/t_core.mjs` (etc.).

Seed note: the game generates `generateFloor(seed + runs*7919 + floor*977)`, so `?seed=-975&fresh`
yields generator seed 2 on floor 1.

## Player journeys and edge cases covered

1. Title: Continue, New Game, Settings, Controls.
2. Town: walk, smash props, restore a building, enter and leave an interior, talk to a keeper, upgrade.
3. Descend: portal, floor 1, roam camps, lockdown arena, exit guardians, stair, floor 2, floor 3, boss, home.
4. Death and Retreat, back to town.
5. Loot pickup, auto-equip, inventory equip, unequip and salvage; level-up perk choice.
6. Save and reload at each stage.

Edge cases probed: dying while the stair timer runs; dying as the boss dies; mashing dash and melee
during hit-stop; pausing during death, transitions and the boss intro; opening menus with buttons
held; losing window focus with keys held; collisions against props next to walls; spawns and portals
landing inside solids; unreachable rooms; gates that fail to seal; corrupt and partial saves;
repeated transitions (resource growth).

---

## Blocker

### B1. The stair to the next floor spawns inside a wall on about 1 floor in 3 (soft-lock). Confirmed
- **Where:** `src/world/dungeon.js:86-89` puts a raised dais on the room centre of any room 12+ tiles
  wide, including the exit room. `src/game/game.js:707-712` (`openPortal`) puts the stair on that same
  centre tile. `game.js:703` needs the hero within 12 px.
- **Evidence:** 1,001 of 3,000 seeds have the stair tile solid; 1,040 have it unreachable. In game
  (generator seed 2) the closest the hero can get is 14.85 px, so the descent never triggers.
- **Repro:**
  1. Open `/?notitle&scene=dungeon&fresh&seed=-975`.
  2. Fight to the exit room (far corner of the minimap) and clear the guardians.
  3. "The Stair Opens" shows, the violet light sits on top of the black dais, and walking around it
     does nothing. The only way out is Pause, Retreat, which never counts as clearing the floor.

### B2. The exit room cannot be reached on about 1.7% of floors (about 5% of 3-floor runs). Confirmed
- **Where:** `src/world/dungeon.js:122-131`. The cavern river is drawn across the whole cavern and
  leaves a 5-tile ford, but plateaus and their spurs (`dungeon.js:66-80`) can sit on the ford. Water is
  solid for walking (`game.js:238-242`), so everything south of the river is cut off.
- **Evidence:** 52 of 3,000 seeds have an unreachable exit room; 121 have at least one unreachable
  room (64 unreachable treasure rooms). All 329 unreachable rooms become reachable if water is ignored.
- **Repro:** open `/?notitle&scene=dungeon&fresh&seed=-907` (generator seed 70). The exit room at the
  top right cannot be walked to; the cavern river has no crossing.

---

## Major

### M1. Dying while the stair timer runs carries you to the next floor alive with 0 HP. Confirmed
- **Where:** `game.js:703-705` starts a 1.0 s `leaving` timer with no invulnerability. `game.js:411`
  gives death 2.2 s. The stair fires first, `main.js:115-118` builds the next floor, and
  `game.js:58` restores `profile.hp` (0) without checking for death.
- **Evidence:** hero arrives on floor 2 with `hp 0 / 240`, `dead = 0`, still playable 2 s later.
- **Repro:** step on the stair with low HP while a spitter pool or shot is about to land; die within
  the next second. You skip the death and continue with an empty orb.

### M2. Every transition leaks all GPU textures; kills leak more during play. Confirmed
- **Where:** `main.js:110` (`teardown`) disposes geometry and materials, then calls
  `R.texCache.clear()` without disposing the textures. `game.js:290` (`remove`) has the same gap, and
  each kill creates 3 to 4 new splat images (`game.js:352`, `358`) whose textures are cached forever.
- **Evidence:** `renderer.info.memory.textures` goes 55, 127, 199, 271, 341, 414, 484 over six
  enter/leave-building cycles (+72 each), then +185 per descent (which includes the full baked floor),
  reaching 1,361 after five descents. During a single floor it grew 258 to 494 in 45 s of fighting.
- **Repro:** enter and leave the tavern repeatedly, or do several runs, with the browser's GPU memory
  view open. Long sessions end in stutter or a lost WebGL context.

### M3. Props can push the hero into a wall, where walking no longer works. Confirmed
- **Where:** `game.js:285-288`. After the wall check, prop circles push the hero out without
  re-checking walls. Once any corner is inside a wall, `game.js:283-284` blocks both axes and zeroes
  velocity every frame.
- **Evidence:** town well (`townScene.js:64` collider overlapping its own wall tiles, `town.js:65`):
  wedged at (527, 354); none of the 8 walking directions frees the hero in 2 s, only a dash toward
  south or east. Tavern (417, 82) and forge (445, 82): wedged by walking alone against the north
  wall; W and D never free the hero, A and S do. In the Spire 1 of 40 enemies ended up embedded the
  same way (camp spawns ignore props, `game.js:641-650`).
- **Repro:** in town, dash diagonally up-left into the right side of the plaza well, then try to walk.

### M4. Lockdown gates do not seal the room on about 9% of floors. Confirmed
- **Where:** `dungeon.js:138-139` drops any door cell whose outward neighbour is a wall, treating it
  as an alcove. A corridor that runs along the room edge with one row outside the room matches that
  test, so it gets no gate.
- **Evidence:** 277 of 3,000 seeds have an arena or exit room you can walk out of while "locked". In
  game (generator seed 6) the start room is reachable with 18 gates raised.
- **Repro:** open `/?notitle&scene=dungeon&fresh&seed=-971`, trigger the Ambush hall, and follow the
  wall next to the gates; one gap is open.

### M5. Progress is only written at transitions; closing the tab mid-floor loses it. Confirmed
- **Where:** `save()` (`main.js:74`) is called only from `toTown`, `nextFloor`, `onDescend`,
  `enterBuilding`, a building purchase and New Game (`main.js:112-121`, `game.js:616`). There is no
  save on pickup, level-up, inventory change, `visibilitychange` or `pagehide`.
- **Evidence:** gained 777 gold, 5 levels and a perk on floor 1, reloaded: 0 gold, level 1, no perks;
  `localStorage` was still empty.
- **Repro:** play a floor, pick an Echo, close the tab before taking the stair. The same applies to
  equipping or salvaging in town and then closing the tab.

### M6. Opening the pack while holding fire silently equips, unequips or salvages an item. Confirmed
- **Where:** `game.js:388-389` opens the pack and runs `handleInventoryClicks` (`game.js:928-936`) in
  the same update. `this.invHover` is only refreshed when the pack is drawn (`game.js:899`), and
  `wasDown` is shared and stale, so a held LMB counts as a fresh click on the last item hovered in the
  previous session.
- **Evidence:** hover pack slot 0, close, hold LMB elsewhere, press Tab: pack went 14 to 13 items and
  the chest slot was filled without any click on it. With RMB/V pressed on that frame the item is
  salvaged (destroyed) instead.
- **Repro:** open the pack, rest the cursor on an item, press Tab. Hold LMB to fire, press Tab again.

### M7. Dash, melee and skill presses are dropped during cooldown and hit-stop (no input buffer). Confirmed
- **Where:** `game.js:415` (dash), `448` (melee), `132-134` (skills) test "pressed this frame AND
  cooldown ready", and `input.endFrame()` clears the press. During hit-stop (`game.js:403`) cooldowns
  tick at 4% speed, so the dead window grows by the full freeze.
- **Evidence:** with a 90 ms hit-stop, melee and dash presses at 33 to 83 ms produced 0 swings and 0
  dashes; without hit-stop the same presses produced 1 each.
- **Repro:** land the heavy third cleave on a pack and tap dash during the freeze: no dash comes out.
  Mashing RMB gives a swing on only some presses.

---

## Minor

| # | Issue | Where | Status |
|---|---|---|---|
| m1 | Keys stay held when the window loses focus (no `blur` handler): the hero kept walking 59 px after focus loss and continues until that key is pressed again. Same for LMB released outside the page. | `input.js:6-10` | Confirmed |
| m2 | A malformed save bricks the game at boot with a black screen and no recovery: `{"inv":{}}`, an equipped item without `stats`, or `{"town":null}` all throw before the first frame. No schema check, no version migration, `start()` is unguarded. Not reachable from normal play today, but any future save-format change will hit it. | `main.js:70-73`, `main.js:233`, `loot.js:95`, `townScene.js:47` | Confirmed |
| m3 | "New Game" erases the save immediately, with no confirmation. | `main.js:198` | Static |
| m4 | Title "Settings" discards the title screen; closing settings drops you into the game. | `main.js:199` | Static |
| m5 | Free heal: unequip and re-equip a +life item; each cycle heals by the item's life bonus. The pack pauses the game, so this works mid-fight. | `game.js:69`, `933-934` | Static |
| m6 | Auto-equip on pickup pushes the old item into the pack with no size check, so the pack can hold 33+ items; the grid only shows 32. It also overrides a manual gear choice. | `game.js:206` | Static |
| m7 | Banner and panel-error timers advance by `1/60` per drawn frame, so on a 144 Hz display banners last 0.7 s instead of 1.75 s. | `game.js:901`, `623` | Static |
| m8 | Alchemist: a phase change during the scythe dash resets `state` but not `e.dashing`, so the next dash skips its wind-up. | `boss.js:16-23`, `55-62` | Static |
| m9 | "Screen flashes: off" is ignored by poison damage. | `game.js:90` | Static |
| m10 | Pressing E repeatedly at the Spire portal restarts the 0.9 s timer and its shake each time. | `game.js:581-582` | Static |
| m11 | Prism Orb reverses velocity inside a wall without stepping out, so it can jitter in the wall for its whole life (worse during hit-stop). It also never damages breakables, unlike every other attack. | `game.js:145-147` | Static |
| m12 | Loot ignores walls and water when it scatters, so gear can land where the hero cannot reach it (pickup radius 10 px, no magnet for items). | `game.js:178-194` | Static |
| m13 | Enemies have no pathfinding or line-of-sight: they walk straight into walls, water and gates; spitters lob through walls; melee and nova also hit through walls. | `game.js:740-846`, `457-470`, `101` | Static |
| m14 | "+ Healing Draught" toast shows even when potions are already at the cap. | `game.js:219` | Static |
| m15 | The view scale is computed once at load; there is no resize handling, and below 640x360 the view is cropped rather than scaled. | `main.js:21-25` | Static |
| m16 | Gamepad cannot pick an Echo card, open menus, use Q, R or potions. A pad-only player is stuck on the first level-up. (Roadmap item 14.) | `input.js:13-27`, `game.js:390-400` | Static |
| m17 | The frame loop has no error guard: any exception inside `frame()` stops `requestAnimationFrame` and freezes the game permanently. | `main.js:178-218` | Static |
| m18 | Transition callbacks rebuild the world from inside `Game.update`; the old instance then finishes its update against removed meshes and re-fills `R.texCache`. Harmless today, fragile. | `game.js:411`, `587`, `705` | Static |
| m19 | If the hero and the Alchemist die in the same moment, the death wins 2.2 s later and the boss clear (Rootling rescue) is lost. | `game.js:411`, `318-333` | Static |
| m20 | Debug URL flags (`rich`, `loot`, `town=`) change the profile and are written to the real save at the next transition. | `main.js:77-79` | Static |

## Design gaps noticed (not bugs)

- Floors beyond 3 never happen: every boss kill returns to town and `onDescend` restarts at floor 1
  (`main.js:116`, `120`), while level, perks and gear are permanent. Difficulty does not rise between
  runs, so the hero outgrows the Spire quickly.
- Death and Retreat cost nothing.
- 404 of 3,000 floors have no lockdown arena at all (only the exit room locks).

## Verified working

- Start room and boss spawn are never inside a wall (0 of 3,000). No locked room lacks doors.
- Double-kill is guarded on every damage path; perk choices chain correctly on multi-level-ups.
- Pause freezes simulation, particles, timers and camera consistently, including mid-death and
  mid-boss-intro.
- Normal death and Retreat return to town cleanly; bolts do not tunnel through enemies or walls.
- `perks: null`, truncated JSON and absurd level values in the save all boot.
