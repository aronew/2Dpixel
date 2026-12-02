# CLAUDE.md: Vaelora handoff

Read this first. It covers what the game is, what has been built and why, where it is going, how
quality is judged, and the practical details you need to keep working without re-deriving
anything.

---

## 0. Read this first: what changed on 2 Dec 2026 (chunk floors and the skill retune)

The sections below predate this and are partly stale. Current state of the dungeon:

- **Floors are chunk-built** with the `chunk-dungeon-kit` skill's pipeline. `src/world/chunks.js` is
  the library (original layouts sized from the kit's measured parameters: open-edged rooms up to
  4×4, walled rooms for the start, exit, ambush halls and treasure, 60 corridor pieces, brine shore
  and deep pieces for the fill). `src/world/chunkgen.js` is the generator (linear regions joined by
  A* corridors, branches, loops, a WFC border fill). `generateFloor` in `src/world/dungeon.js`
  rasterises the chunks and `furnish()` adds what the game expects (room kinds, the vat, the stair,
  hazards).
- **The outing loop is switched off**, by the user's choice: no Fallen Quarter district, cellar
  doors, captives, gate key, wards, shrine puzzle or secret rooms on chunk floors. A floor is a
  plain descent (`outing === 'spire'`): reach the stair's keeper, kill it, go down; the Alchemist
  is every third floor, then home. The older generator and its loop are still in the code behind
  `?gen=rooms` (add `&open` for the district).
- **Kept from before:** audio, the combat rework (guns, cards, stagger, siphon), walked stairs,
  spikes and timed arrow lanes (no pressure plates), the rebuilt town and interiors, the lab look.
- **On the back burner** (`ENEMY_ROLES = false` in `game.js`): the Cantor and the Penitent's front
  plate. Don't re-enable without asking.
- **Tuned from the kit:** camps come from spawn areas (`src/game/spawns.js`: faction-pure groups of
  3/4/5, Small chances 0.3 to 1.0); drops use pools (`src/game/drops.js`, including the reference's
  empty droppers); enemy health tiers and near-flat XP follow the reference ratios; the Settings
  menu has the four difficulty presets. The camera pans into a new area instead of snapping.
- **Also from the kit (second pass):** rounded, diagonal and point shore pieces; chasm pieces
  (`CHASM` in chunk art becomes an unwalkable pit listed in `map.chasm`, drawn dark by the scene);
  barrier variation along rock edges (16 profiles, in `rasterise`); a wide `Broad` corridor cut;
  ten entrances; a custom spawn collection for nooks; one side region picked the kit's way (one
  counted room plus two fillers); conditional droppers; hit variance and knockback levels on
  `hurtPlayer`; lasting effects on the hero (`afflict`: poison, burn, bleed, stun); the kit's
  attack timings (melee about 2s, ranged about 5s, each hit heavier by the square root of the
  slowdown); mob speeds capped at 0.6 of the hero's; hero damage ×1.015 per level.
- **Still not done from the kit:** multi-cell corridor pieces, extra decorative floor variants,
  the camera and wall margin values, block/parry/counter chances, the trapping web effect.
- **Doors, not stairs or portals (user, 2 Dec):** the way on is a big door in the exit room's back
  wall (`doorSprite` in `dungeonScene.js`, `map.exitDoor`); it is sealed until the keeper dies, then
  you walk through it. Below floor 1 the hero arrives through a door too (`map.entryDoor`). The user
  called the old stair "tiny" and "terrible".
- **The Brood-Mother keeps the door (user, 2 Dec):** a giant skull-backed spider drawn with PixelLab
  from the user's own reference image (`public/sprites/brood/`, PixelLab character
  `c945548b-48d5-4af5-8cb5-5775bf05e4be`; concept steps in `art/concepts/`). Enemy kind `brood` in
  `game.js`: bite, a web volley that roots, a pounce that throws the hero and shakes biters loose.
  Her room is held by vermin. If the sprite is missing, a Choirmaster keeps the door instead.
- **No Carapax and no Warden (user, 2 Dec):** the user disliked both. The exit's keeper is a
  Choirmaster: an elite Acolyte (`makeElite`: 4.9× life, five-orb volley, violet cast, elite drops),
  the kit's "elite version of an ordinary enemy". Elite groups use it too. Don't bring either back.
- Check tools: `node tools/gen_check.mjs` (seeds) and `node tools/sim_drops.mjs` (drop rates).
- The user rule on reference content: use the kit's parameters freely, but layouts and names stay
  Vaelora's own.

---

## 1. What the game is

**Vaelora** is an original **2D, 3/4 top-down pixel-art twin-stick action RPG** that runs in the
browser.
- **Pitch:** "Doom x Diablo", in the spirit of **Dreadhunter**. Fast, kinetic twin-stick combat
  (ranged bolts plus a melee combo plus a dash), Diablo-style loot, procedural dungeons, biomes,
  and a hub town you rebuild.
- **Visual target:** **Emberville** (Steam app 2295170). A dark, desaturated world with warm
  point lights, chibi characters, black wall tops, lush village art and big VFX.
- **Bar:** "AAA indie". It should stand side by side with Emberville screenshots and not look
  worse.
- **Originality:** match Emberville's *quality tier and mood*, never its assets, characters or
  levels. All art is PixelLab-generated or drawn in code.

**Story** (full bible in `docs/LORE.md`, written by the user; use it, don't rewrite it):
- The world: Oru'Vex, the Vexari/Orun, the Lirien Kindreds, Rootlings, the Blight-Tide and the
  Sovereign Prism.
- The hook, chosen by the user: the hero **wakes in a harvesting vat** inside the Spire with half
  their Anima drained.
- The hero is ambiguous. They are a **Dusk-Drifter** Lirien in a **horned war-helm with glowing
  violet eyes**. They have **no wings** (the user asked for them to be removed). They must never
  be confused with the hooded Choir enemies.
- Loop: dive the Spire, rescue Rootlings and Anima Shards, rebuild the town of Vaelora.

Design pillars and the research on similar games are in `docs/DESIGN.md`. The roadmap and critic
log are in `docs/ROADMAP.md`.

---

## 2. The user: how they work and what they care about

- They play the published build and give feel-based feedback. They value **satisfying,
  dopamine-heavy game feel** above everything.
- They often send reference screenshots (usually Emberville). When they do, match the
  *structure* of the reference closely.
- **Standing rules from their feedback** (all applied; don't regress them):
  - Chibi proportions for every character.
  - The hero is a horned-helm knight with violet eyes and **no wings**.
  - **Shadows must not make things look like they float.** Contact shadows sit under the
    footprint, with the bottom edge only 1–2px past the base.
  - **Any raised ground you can't walk on has a BLACK top.** Walls, cliffs, plateaus, interior
    walls. Emberville's black areas are raised tops, not pits.
  - Houses face the camera (front-facing).
  - **No red attack telegraphs / danger zones.** Enemies only show a **small, 1px-wide red "!"**
    when they first notice you.
  - Big VFX everywhere: slashes, muzzle flashes, impacts.
  - Everything breakable (chairs, tables, barrels, boxes...) with a satisfying shatter. Enemy
    deaths must feel great.
  - Interiors are **small outside, big inside**. Their walls follow Emberville: black tops framed
    by orange timber beams with square post caps, and wall faces with wainscot and windows.
  - **Pacing:** not every room is a lockdown fight. Mostly open exploration with roaming camps;
    only a few gated ambush arenas; breathers and treasure. The user said it plainly: "room after
    room another battle... too predictable."
  - UI, HUD and menus must look AAA (ornate frames, liquid orbs). Fog is liked ("the fog is
    rad").
- **Feedback of 1 Dec 2026** (with five reference screenshots, saved in `refs/user/1-5.webp`,
  gitignored; 1 is the hub, 2 to 5 are dungeon/zone sections). Treat these as standing rules:
  - The hub must be big, dense and alive like reference 1, 3 and 5: dark teal ground, organic
    cobble and dirt paths (never straight bright brick strips on a grid), terraces with stone
    retaining walls and stairs, water with bridges, fences, stone lanterns, clutter, NPCs doing
    things. "Lame, small, not much going on" was the verdict on the old town.
  - Interiors must be dense and cosy with a rich back wall; the old ones "don't look good".
  - Dungeons must be **places with a story**, not rooms of waves: themed zones like the
    references (camp, ruined village, alchemy lab), objectives and lore beats that progress the
    story, enemies standing in the world rather than popping in. They should also be bigger.
  - **Enemies must make sense in the world.** No unexplained machines (the Carapax "big metal
    machine" was called out).
  - **Props face the camera** (front view with a little top, like the references). Nothing drawn
    at an isometric three-quarter turn (the old chest and bookshelf were called out).
  - Skills must read and feel great: no slow projectiles that never arrive, no thin blink-and-miss
    beams. E is now a fat channelled beam, R a fast orb that anchors, pulls and detonates.
  - The main menu must look premium: painted key art, crisp native-pixel logo. **Never scale text
    or sprites with smoothing** (the old 4x-scaled title font was "blurry, amateur").
- **Second message of 1 Dec 2026, about dungeons** (standing rules):
  - Each dungeon is a **big world with a direction**: several named sections in a fixed story
    order. The story beats happen the same way every run; only the route changes with the
    procedural layout. "Not just clearing waves", "not small zones".
  - Secret rooms; locked doors whose key must be found; floor spikes that rise on a cycle
    (dashing over them is safe); wall arrow traps that need timing.
  - **It must be challenging.** "Enemies are really easy to kill and the player never dies."
- **Hero readability (1 Dec):** a little soft bloom around the hero is wanted, with edges faded so
  no circle is visible. No hard-edged discs or rings of light around characters.
- **Third message of 1 Dec 2026** (standing rules; these override any critic asking for more clutter):
  - **Props must be purposeful, not scattered.** "Too many random props around the rooms and the
    town, it looks pretty wild." Dress in a few deliberate groups that say what a place is; leave
    clean ground between them. Never fill space for its own sake.
  - **Hazards must be placed strategically, and there should be fewer.** Spikes and arrow traps
    belong at chokepoints, guarding treasure, keys and shortcuts, in a few designed gauntlets; not
    "randomly everywhere".
  - **Goals must not feel random.** One clear goal at a time, each following from the last with a
    stated reason, so the floor reads as one story.
- **Fourth message of 1 Dec 2026** (standing rules):
  - Enemies are "still too easy to kill" after the first rebalance: keep pushing toughness and
    threat until fights are a real challenge.
  - **No cheesy zap sounds.** Gunfire must sound weighty. Characters need voices: the hero makes
    short boxer-style effort grunts ("hut", "ha") on sword swings; enemies grunt, bark and snarl
    when they attack, get hit, notice you and die.
- **Token use (1 Dec):** "don't offload everything to agents, so I don't burn through so many
  tokens." Do the work directly; keep subagents for the blind critic and for the rare job that is
  genuinely large and separable. Never run several big agents at once.
- **Fifth message of 1 Dec 2026: what a "dungeon" is** (with Emberville references saved as
  `refs/user/7-11.webp`; this replaces the rooms-and-corridors design):
  - A dungeon is **an open, corrupted town or district that has been taken over**, not a maze of
    tight rooms. Wide open ground to explore and move in, with irregular organic edges; black
    raised masses with stone rims as islands and borders; water; a few paths; ruined houses.
  - **Sparse and deliberate.** "It's not cluttered with a bunch of stuff, it's all deliberate."
  - **Houses inside the dungeon can be entered.** Tight rooms exist only there or where there is
    a reason for them; they are never the whole design.
  - **Sections connect through doors** you walk through, like one big world, not a portal that
    sends you to the next level.
  - "Right now it is a bunch of randomness with tight rooms" and "all the same looking": each
    section needs its own identity.
- **Town must read as an actual town** (1 Dec, reference `refs/user/13.png`): streets lined with
  buildings, each building with its own character and a fenced yard that shows what it is (the
  reference has a house with a huge cauldron and pipes beside it), paved lanes between them. "Not
  a square with a bunch of random carts and boxes everywhere."
- **The lab halls are liked as a deeper place** (1 Dec): the rebuilt Vat Depths rooms were "pretty
  good" and should be "a place you go to when you reach deeper into a section". Keep both: the
  open fallen district on the surface, the lab halls below it. Floor 1 is the district; floors 2
  and 3 are the lab (`generateFloor(seed, { open })`).
- They originally asked for a `/loop` workflow. Implement a roadmap item, then have a **harsh,
  separate critic subagent** blind-compare screenshots against Emberville, and repeat until the
  critic is wowed. See section 5.
- Always **publish the playable build as an Artifact** after meaningful changes (section 7). They
  test from that link.

---

## 3. What has been built (and why)

### Tech
- **Vite + Three.js** with a custom pixel renderer (`src/render/renderer.js`).
- Renders at a native **640×360**, then integer-upscales.
- Separate **albedo and emissive** passes. The composite shader does banded, dithered point
  lights (up to 48, culled to the view), bloom with soft-clip, volumetric fog banks (fbm, lit by
  the lights), grading and vignette.
- We picked this over a game engine so the dark-with-glowing-light look is fully controllable,
  and the game ships as one web page.
- Sprite API:
  - `R.sprite(img, {kind 0 solid / 1 glow / 2 shadow, emi, ax, ay, sortY, flip, rim, ...})`
  - `R.place(mesh, x, y, sortY, flip)`, `R.setImage`, `R.setPivot`
  - `R.dynamicLayer` for particle layers
- Images are `Img` objects (`src/art/img.js`, with RGBA in `.d`). Sprites depth-sort by `sortY`
  (the foot y).
- Tile size `T = 16`.

### Code map

**Top level**
- `src/main.js`: entry point.
  - Asset loading.
  - Modes: town, dungeon, arena, plus `interiorId`.
  - `build()`, `toTown`, `nextFloor`, `enterBuilding` / `leaveBuilding`.
  - Atmosphere per mode, the title-screen loop, the save (localStorage `vaelora-save-v1`) and
    settings (`vaelora-settings`).
  - The debug autopilot.

**`src/game/`**
- `game.js`: the `Game` class, everything in play.
  - Player movement, dash, bolts, melee combo (RMB/V), skills Q/E/R (Anima cost).
  - Enemies and AI (`updateEnemy`), `hurtEnemy` / `killEnemy`.
  - Loot, encounters and gates (`updateEncounters`), roaming camps (`populateFloor`,
    `wakePack`).
  - Town interactions (`updateTown`), camera.
  - `solidAt` (walls + water + gates) vs `wallAt` (projectiles fly over water).
- `breakables.js`: the `BRK` table (hits and material per prop name), `makeBreakable`,
  `hitBreakables`, `shatterProp`, `updateBreakables`. Scenes register props; the Game hits them
  from melee, bolts, nova and lance.
- `boss.js`: the Alchemist. `loot.js`: items, affixes, rarities. `perks.js`: perk cards.
  `input.js`: keyboard, mouse and gamepad.

**`src/render/`**
- `particles.js`: CPU-rasterised pixel particles drawn into a glow layer and a lit matter layer.
  - Effects: slash, muzzle, shock, star, ring, flash, sparks, smoke, gibs, embers, feathers,
    scorch, pool, motes.
  - `shatter()`: slices any sprite into its own pixel chunks, which tumble, bounce and fade.
    Used for broken props and enemy bodies.
  - `soul()`: Anima wisps that home onto the player.
- `ui.js`: UI kit. Silkscreen pixel font as glyph canvases; PixelLab frames for orbs, bars, slots
  and windows (nine-slice).
- `hud.js`, `menus.js`: pause, inventory, perks, building panel. `title.js`: title screen and
  main menu (key art `public/ui/title.png`, wordmark built in code from glyph bitmaps via
  Scale2x, list menu).

**`src/world/`**
- `dungeon.js`: the floor generator. 140×104 tiles, about 13 rooms joined by an MST plus loops,
  chamfered corners, alcoves, cover stubs, one big cavern with plateaus and a river with a ford,
  pools, doors.
  - **Room roles:** `start`, `exit` (guardian arena, or the boss every 3rd floor), `arena` (1–2
    big halls that lock their gates), `treasure` (2 small rooms with a chest), `quiet` (empty),
    and `roam` (open, with dormant camps).
- `town.js`: the `BUILDINGS` list.

**`src/art/`**
- `terrain.js`: bakes the dungeon floor and walls (cobble Voronoi, black wall caps with stone
  trim, terraces on large wall masses, water). `townGround.js`: the town ground and forest
  plateau.
- `sprites.js`: procedural sprites (shadow blobs, flames, barrels, splats...). `props.js`: the
  PixelLab dungeon prop pack. `sheets.js`: loads PixelLab character folders. `palette.js`: RGB
  ramps.

**`src/scenes/`**
- `dungeonScene.js`, `townScene.js`, `interiorScene.js` (themes: forge, apothecary, tavern,
  shrine; `ROOMS` layout; Emberville-style wall bake), `vistest.js`.

**`public/`** (all PixelLab output)
- `sprites/<char>/...`: 8-direction rotations and animations, with `metadata.json`.
- `sprites/critters/`, `props/p0-15`, `icons/i0-63`, `town/` (b = restored houses, r = ruins,
  l = landmarks, d = decor), `ui/`, `interior/f0-15`.

**`tools/`**
- `serve.sh`: starts vite on port 5173 if it isn't running.
- `shot.mjs`: one screenshot. `burst.mjs`: timed screenshots.
- `singlefile.mjs`: the artifact build.
- `fetch_refs.mjs`: downloads the Emberville references.

### Feature state
- **Combat:**
  - Bolts (LMB), 3-hit melee combo (RMB/V; the third hit is a heavy cleave), dash (Space,
    i-frames), skills (Q nova, E lance, R orb), potions (F).
  - Hit-stop, trauma shake, merged damage numbers.
  - Enemies: acolyte (ranged), penitent (brute), imp, biter, spitter, the Carapax elite, and the
    Alchemist boss (every 3rd floor).
- **Kills:**
  - The body shatters along the killing blow, with bright, glowing chunks.
  - Ichor spray and a splat trail.
  - Shock ring, light pulse, and Anima souls that fly into the hero (+2 Anima each).
- **Breakables:** wood, glass, paper, hay, plant, metal, stone, water and wax each have their own
  debris. Sturdy props take several hits and wobble in between. Chests drop loot.
- **Pacing:**
  - Roam rooms hold dormant packs that idle near camp. A pack wakes when the hero comes within
    about 120px, shoots near it, or hits one; camps beyond 520px are frozen.
  - Only `arena` and `exit` rooms raise gates.
- **Progression:** XP, perks, loot with affixes, inventory and equipment. Saved:
  gold/shards/potions, town building levels, rescued Rootlings, gear.
- **Town:**
  - A lush village with a forest plateau rim, fog, lamps, a campfire and the Spire portal.
  - Ruined buildings can be restored, and restored ones can be entered.
  - Rootling NPCs, keepers in the interiors. Melee works in town, so props can be smashed.
- **Interiors:** a main hall plus left and right wings through doorways in beamed partitions, and
  an entry corridor at the bottom. Furniture comes from the PixelLab interior pack and is all
  breakable; it respawns when you re-enter.
- **UI:** title/main menu (Continue, New Game, Settings, Controls), AAA HUD (liquid orbs, ornate
  bars, skill slots), pause menu, inventory, perk cards, minimap.

---

## 4. Where it is going (next work, in priority order)

`docs/ROADMAP.md` has the checklist. In short:
1. **Re-run the critic loop** on the current build. The last rounds predate interiors,
   breakables and the pacing rework.
2. **Biomes 2–3:** Blighted Mire and Deep-Glow Caverns, each with tiles, props, enemy variants
   and a boss. Each biome is 3 floors plus a boss. The rest of the biome list is in DESIGN.md.
3. **Audio.** There is none yet. PixelLab can generate SFX and music. Every hit, break, death and
   pickup needs a sound.
4. **Exploration depth:** secret rooms, shrines, lore pages that carry memory fragments, elite
   packs with modifiers.
5. **Hub depth:** vendors with stock, a stash, more restorable buildings, and visible town growth.
6. Polish and performance: run summary, controller, particle budgets.

---

## 5. The benchmark: how quality is judged

- **Reference set:** Emberville's Steam screenshots. They are not in git; download them with
  `node tools/fetch_refs.mjs` into `refs/emberville/`, which is gitignored. They are
  **reference only**: never ship them, trace them or copy their pixels.
- **The critic loop**, run after every visible change:
  1. Take 1920×1080 screenshots of the game at `scale=3`. Pick comparable scenes: dungeon
     combat, town, interior, boss.
  2. Pair each one with a similar Emberville shot. Randomize which one is A or B, and keep the
     key private, for example in a scratch file.
  3. Spawn a **separate, harsh critic subagent** that has no context about which image is ours.
     Ask it to score each image 1–10 on: overall polish, environment art, lighting and mood,
     characters, VFX, UI, readability and composition. It must name the weaker image and the
     **top 5 concrete fixes**.
  4. Fix the top issues, re-shoot, and repeat until we win or tie consistently.
  5. Log the result in the ROADMAP critic log.
- So far: rounds 7–8 traded wins on dungeon frames (we won on lighting) and lost on boss
  spectacle and on empty floors.
- **Also benchmark feel**, not just stills: big hit-stop and VFX on hits, no dead time between
  interesting moments, and readable enemies.

---

## 6. Art pipeline (PixelLab)

- PixelLab is attached as an MCP connector (`mcp__pixellab__*`). The plan allows about **2,000
  generations a month**; roughly 350 had been used by late Nov 2026. Check with `get_balance`
  before big batches.
- **Characters:**
  - `create_character` (chibi prompt: big head, a third of total height, short body), 8
    directions.
  - Then `animate_character` (idle, walk/run).
  - Download into `public/sprites/<name>/` with the same folder layout and `metadata.json`.
    `sheets.js` loads that layout.
- **Props, furniture and UI:** `create_1_direction_object` or `create_ui_asset`, then
  `select_object_frames`.
  - **Gotcha:** after selecting frames, the review URLs die. Download through
    `https://api.pixellab.ai/mcp/objects/{newId}/download` instead.
- Keep sprites at native scale (characters about 48–64px tall at 640×360). Pick colours that sit
  in the palette; glow masks are derived by colour predicate (`emissiveFrom`).
- We evaluated the `pixel-art-studio` repo early on. PixelLab won on quality and consistency.

---

## 7. Running, testing, publishing

Run locally:
```bash
npm install
```
```bash
sh tools/serve.sh
```
Then open http://localhost:5173/. Screenshot with:
```bash
node tools/shot.mjs "/?notitle&scene=dungeon&scale=3&seed=5" shots/x.png 2500
```

**Debug URL params:**

| Param | Effect |
|---|---|
| `notitle` | skip the title screen |
| `scene=town\|dungeon\|arena` | start in that mode |
| `in=tavern\|forge\|apothecary\|shrine` | start inside a building |
| `at=x,y` | spawn at a tile position |
| `seed=N` | dungeon seed |
| `scale=3` | force the upscale factor |
| `town=tavern:1,forge:1` | set building levels |
| `fresh` | ignore the save |
| `rich` | resources |
| `boss` | force the boss |
| `sim=2` | autopilot |
| `pause`, `inv`, `perk`, `loot` | open menus for screenshots |
| `t=` | fixed time |

`window.__game` exposes the live Game, which is handy in Playwright, for example
`__game.enemies` or `__game.killEnemy(e, dx, dy)`.

**Playwright** is preinstalled. Launch chromium with
`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` for WebGL.

**Publishing the playable Artifact** (the user tests from this link):
```bash
npx vite build --base ./
```
```bash
node tools/singlefile.mjs
```
Then publish `dist-single/index.html` with the Artifact tool. The existing artifact is
https://claude.ai/artifact/WrChwtJGSJ4VDVHUhUWKMi; republishing the same file path keeps that
URL.
- `singlefile.mjs` inlines the JS and CSS and base64-packs every asset in `dist/` into
  `window.__ASSETS`, with a `fetch` shim. That's needed because an artifact can't host about 370
  separate files and asset paths are absolute (`/sprites/...`).
- If you add a new top-level asset folder under `public/`, add it to the shim's folder list in
  `singlefile.mjs`.

**Git:** work on the branch you are given. Commit messages end with the attribution lines from
the system reminder. Don't commit `dist/`, `dist-single/`, `refs/` or `shots/tmp_*`.

---

## 8. Gotchas and conventions

- **Pixel art stays pixel art:** alpha is hardened to binary on load, and everything snaps to
  the 640×360 grid. Don't add smooth scaling or rotation of sprites, except 90-degree steps in
  particles.
- **`String.replace` with generated JS:** the minified bundle contains `$'` and `` $` ``. Always
  pass a *function* as the replacement (already done in `singlefile.mjs`).
- Breakables keep a reference to their collider array entry (`col`), which is spliced out of
  `S.solid` on break. Scenes must push the same array object they pass to `makeBreakable`.
- Enemies in roam rooms have `room = null`, so they never count toward an arena clear. Arena
  enemies get `room = <room>`.
- Lights: `{x, y, r, c, i, base, flicker}` pushed to `S.lights`. Transient flashes go through
  `game.pulse()`.
- The particle matter layer is lit by scene lights. Things that must read in the dark need a
  glow-layer contribution (see the `bright` / `glow` options on `shatter`).
- Transitions (`onExit`, `onDeath`, `onDescend`, `onEnter`, `onLeaveInterior`) are queued by
  `main.js` and run between frames, never from inside `Game.update`. Tests must wait a frame.
- One-frame particle primitives use `once: true` (drawn once, removed on the next update). Use
  them for anything re-emitted every frame (beams, halos) instead of tiny `life` values.
- `tools/qa/` holds the regression checks (generator fuzz and Playwright probes). Run
  `node tools/qa/genfuzz.mjs` after touching `dungeon.js` and `node tools/qa/t_core.mjs` /
  `t_more.mjs` after touching collision, transitions or saves. `docs/QA_REPORT.md` lists what
  they cover.
- Probing for missing animation frames returns 404s by design (`sheets.js` stops at the first
  missing frame).
- Keep the user's lore names and spelling exact: Vaelora, Oru'Vex, Vexari, Orun, Lirien,
  Rootlings, Blight-Tide, Sovereign Prism, Anima.
