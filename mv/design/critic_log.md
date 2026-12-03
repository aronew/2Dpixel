# Vesper Reach: blind critic log

Each round shoots four 1920×1080 frames of the game (`node mv/tools/shoot_set.mjs shots/tmp/cN`):
exploration (mossbound_10), combat with a mid-swing slash (mossbound_08), the Mossback Warden boss
fight (mossbound_22) and a second biome (catacombs_20). Each frame is paired with a Steam screenshot
of a shipped pixel-art metroidvania, both re-encoded the same way (JPEG q90, 1920×1080), in random
A/B order. The key stays in the session scratchpad. One harsh critic subagent, with no context about
which image is ours, scores both on polish, environment, lighting, characters, VFX, UI, readability
and composition, names the weaker image and lists the top 5 fixes.

The loop stops when the critic picks our frame as better or tied on all four pairs and says it is wowed.

| Round | Result | Ours (avg) | Refs (avg) |
|---|---|---|---|
| 1 | lost 4/4 (overwhelmingly or clearly) | ~3–5 | 8–9 |
| 2 | lost 4/4 (clearly or overwhelmingly) | ~4–5 | 8–9 |
| 3 | **won 1/4** (exploration, slightly); lost combat and boss clearly, catacombs overwhelmingly | 5.6 / 5.6 / 5.0 / 4.0 | 4.9 / 7.0 / 6.8 / 7.9 |

## Round 1
- **Verdict:** every reference won.
- **Top fixes:** flat black rock masses with no texture or rim; stair-stepped background silhouettes;
  tiny characters; weak hit VFX; HUD too plain.
- **Done:** procedural terrain shader (rounded corners, lit rims, moss lips, drips, grass blades,
  embedded gems); per-biome background detail layer; speed-streak slash; new palette for enemies;
  ornate HUD.

## Round 2
- **Verdict:** every reference won, but the gap narrowed on lighting.
- **Top fixes:**
  1. Black masses still need texture and a rim.
  2. Enemies and bosses are far too small (a boss should be 3–4× the hero).
  3. Background silhouettes are stair-stepped, and the same arch repeats.
  4. No warm local light sources.
  5. Hit payoff is weak; HUD shows zero counters.
- **Done:**
  - Enemies ×1.5, bosses ×1.8 and hero ×1.35, drawn at native pixel density; hitboxes scaled.
  - Rock interiors get large stones and roots; terrain is lit.
  - Kit layers re-traced to 1px edges.
  - Lantern posts with warm lights flank side gates; chandeliers burn warm.
  - The hit flash is a four-point impact star aligned to the strike.
  - Breakable walls are cracked masonry instead of a flat black block.
  - Zero counters are hidden; the empty silk vessel shimmers.

## Round 3
- **Pairs:** exploration vs a dark lantern-lit platformer frame, combat vs a gothic dungeon fight, boss vs a
  forest boss fight, catacombs vs a purple cave boss fight.
- **Verdict:** first win: our exploration frame beat the reference slightly (its lamps used hard disc halos and
  its HUD was cropped). The boss was "programmer art" (a circle on a stick, the same value as the arches), the
  catacombs frame was "almost empty" with flat rounded rectangles and a placeholder-looking breakable wall,
  and the enemies were "featureless blobs" in the background's own hue.
- **Top fixes:**
  1. Redraw the boss and enemies with real rendering and hue separation (bone or rust against green), glowing eyes, clear silhouettes.
  2. Value structure: near-black platforms with a lit moss rim, warm hot-core lights near the hero.
  3. Crafted tiles instead of a brick grid; set-dressing clusters; remove the zig-zag placeholder patches.
  4. A second hue: cool shadows against warm lights, one saturated accent per scene; no chromatic smear.
  5. Fill dead space: dark foreground silhouettes at the frame edges, motes, spectacle.
- **Done:** see the round 3 commit: form shading for every creature, the new Warden, complementary enemy palettes
  with glowing spots, Voronoi stones, split-tone grading, depth darkening, foreground pillars/vines/chains,
  candle clusters with warm lights, the thorn-vine arena seal, rubble breakables, chromatic fringe only on hurt.
