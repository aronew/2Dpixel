# CLAUDE.md: Vaelora handoff

Read this first. It covers what the game is, what has been built and why, where it is going, how
quality is judged, and the practical details you need to keep working without re-deriving
anything.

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
- `spawns.js`: Small/Medium/Big enemy groups (3/4/5 enemies) and the difficulty presets.
- `drops.js`: drop pools per enemy and per breakable, loot tables, quality weight sets.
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
  main menu.

**`src/world/`**
- `dungeon.js`: `generateFloor(seed, {floor})`. Builds a floor with the chunk pipeline, then
  rasterises the placed chunks into the tile map and the room list. `floorRecipe(floor)` is the
  recipe. The older rooms-and-corridors generator is kept as `generateFloorLegacy` (automatic
  fallback, or `?gen=rooms`).
- `chunks.js`: the chunk library (all original layouts, sized from the reference kit's measured
  parameters). A chunk covers one or more 10×10-tile cells and has tile art plus nine sockets per
  cell, derived from the art. Open rooms (`cave`, ring 0) have floor to the chunk edge with rock
  lobes closing some edges, so neighbours run together; walled rooms (`room`, 2-tile ring: start,
  exit, ambush halls, treasure, oratory) only open at doorways. Paths: 15 open-edge masks × 4
  cuts. Borders for the WFC: rock, brine `Shore_*` and `Deep_*` pieces, storage nooks.
- `chunkgen.js`: the generator, ported from the `chunk-dungeon-kit` skill. Steps: `LinearRegion`
  (entrance → rooms → exit, joined by A* corridors; `from: 'placed'` makes a side branch),
  `ConnectChunks` (loops), `WFC` (border fill, lowest summed weight first). `populate` rolls spawn
  areas into camps with its own RNG.
  - **Room roles:** `start`, `exit` (guardian arena, or the boss every 3rd floor), `arena` (gated
    ambush hall; 1 per floor, 2 from floor 3), `treasure`, `quiet`, `roam` (camps), `nook`
    (storage closet hung off an unused doorway by the WFC).
  - Doorways open only where both chunks offer an open edge; rooms that share a wall join only
    if the generator linked them.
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
- `gen_check.mjs`: runs the floor generator over many seeds (failures, room and camp counts);
  `--show <seed>` prints a floor. `sim_drops.mjs`: Monte-Carlo drop rates. Run both after
  touching chunks, recipes or drop tables.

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
| `gen=rooms` | use the older room generator |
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
- Probing for missing animation frames returns 404s by design (`sheets.js` stops at the first
  missing frame).
- Keep the user's lore names and spelling exact: Vaelora, Oru'Vex, Vexari, Orun, Lirien,
  Rootlings, Blight-Tide, Sovereign Prism, Anima.
