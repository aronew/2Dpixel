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
| 4 | **won 2/4** (exploration clearly, boss clearly); combat lost slightly, catacombs clearly | 6.1 / 7.1 / 7.5 / 4.9 | 4.9 / 7.4 / 5.9 / 7.5 |
| 5 | **won 1/4** (exploration slightly); combat and catacombs lost clearly, boss slightly | 6.3 / 6.1 / 6.4 / 5.6 | 5.9 / 7.8 / 7.3 / 7.5 |
| 6 | **won 1/4** (exploration slightly); combat lost clearly, boss and catacombs only slightly | 5.8 / 6.0 / 6.6 / 6.1 | 5.9 / 7.6 / 6.9 / 6.6 |
| 7 | **won 1/4** (exploration clearly); combat lost only slightly ("wow: yes, narrowly"), boss and catacombs clearly | 6.4 / 6.75 / 5.9 / 5.6 | 4.8 / 7.0 / 6.5 / 6.75 |
| 8 | **won 2/4** (exploration clearly, combat slightly); boss lost by 0.1, catacombs slightly | 6.75 / 7.0 / 6.4 / 6.4 | 5.6 / 6.6 / 6.5 / 6.9 |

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

## Round 4 (same references as round 3)
- **Verdict:** the new Warden won the boss pair clearly (7.5 vs 5.9); exploration won clearly; combat lost only
  slightly (7.1 vs 7.4). The catacombs frame still lost clearly: empty purple haze, flat black ceiling masses,
  a square-cut cobble patch (the old breakable tile), two figures standing still.
- **Top fixes:**
  1. Fill dead space; give dark masses material and lit rims; background silhouette layers at 25–40% value.
  2. HUD safe area (ours was fine; the reference was cropped).
  3. Make light fall off and land on things; rim-light characters in a light.
  4. Characters read: brighter hero with a backlight edge, ~20% larger; enemies with faces and limbs.
  5. Show action in every hero shot.
- **Done:**
  - Breakable walls are drawn by the terrain shader (seamless with the rock) with a crack overlay; the
    terrain texture updates when they shatter.
  - Organic wall and ceiling silhouettes (larger noise displacement); stronger stone texture.
  - Dark rooms are less crushed (ambient ×0.6, background light 0.56).
  - Hero ×1.5 (was ×1.35) with brighter cloak values; crawler redrawn with a bone face mask and glowing eyes.
  - The catacombs detail layer is an ossuary nave: uneven pointed arches, collapsed bays, skull-stacked piers,
    a great window under a gable, faceted crystals, hanging chains.
  - The detail layer sits at mid value with brick-course masonry, so architecture reads as stone.
  - Ceiling vine curtains hang in front of the play layer; the free-standing foreground pillars were removed.
  - Chandeliers throw more light; the catacombs shot now shows a strike.

## Round 5 (same references)
- **Verdict:** exploration still won (atmosphere and lighting). A new critic was harsher on the rest:
  - The slash was "a smooth white crescent with a soft gradient, vector art pasted onto pixel art" and covered the hero.
  - Actors were small and dark-on-dark.
  - The gameplay sat in a thin strip at the bottom of the frame.
  - Every frame was "one hue of olive / violet".
  - The Warden's belly was a "banded pumpkin" and its maul head a flat rectangle with a glyph; it hovered over a gap.
  - The catacombs had a flat Voronoi floor slab, a pasted brick panel and one repeated vine squiggle.
- **Top fixes:**
  1. Characters pop: a 1px rim light, saturated accents, bigger on screen.
  2. A real pixel-art slash: 3–4 snapped frames, stepped ramp, tapered, in front of the hero.
  3. Terrain must not eat the frame: dark interiors, lit lips, detail only near edges, action in the middle 60%.
  4. Break single-hue grading with warm light pools at the action point.
  5. Repaint the boss with stepped ramps and a riveted iron maul, ground it, and vary arches and vines.
- **Done:**
  - **Slash:** a hand-stepped pixel crescent (white, pale cyan, sky, deep blue), tapered at both tips, held in front of
    the hero and drawn unlit with a faint bloom. The full crescent frame holds longest; combo swings sweep upward.
  - **Rim light:** every character's silhouette edge facing its strongest lights takes their colour (selective
    outline), with a cool backlight from above. The hero carries a warm lantern light.
  - **Camera:** keeps the hero's feet at least ~20% up the frame, even inside locked beats, and may show ground below
    the room.
  - **Terrain:** a smooth distance field lets interiors fall to near-black far from edges. Buried bones and skulls sit
    just inside edges.
  - **Warden:** lamellar chest plates and a beveled, riveted iron maul with moss, all stepped by hand. A dithered
    contact shadow sits under the boss.
  - **Impact star:** smaller and crisper. Boss hits land at the slash front, not on the hero.
  - **Set dressing:** vine curtains vary in spacing, length, leaves and root tangles. Masonry shows only in organic
    patches. The mossbound background gains a broken tower and a great tree.

## Round 6 (same references)
- **Verdict:**
  - Exploration won again: "real depth, layered ruins, chandelier, haze".
  - The catacombs gap closed from clearly to slightly, and the boss pair stayed a slight loss.
  - Combat still lost clearly. The reference has dense hand-crafted masonry and storytelling props.
- **Remaining complaints:**
  - The boss mixes styles: the hammer and horn look flat or smooth, the banded belly reads as a "barrel or burger", and
    a white rim surrounds it like a selection outline. One leg stood over a gap.
  - The ground band below the floor is a uniform crack texture.
  - Fog sits on the gameplay plane, and every frame is one midtone hue.
  - Enemies are small and brown on olive; the hero lacks costume detail.
  - Hit VFX are thin, and the slash has one shape.
- **Top fixes:**
  1. Fog only on background layers; a lighter, less saturated background; a darker play layer; one complementary accent.
  2. Hand-placed stones, strata, roots and buried masonry in the ground band.
  3. Enemies 1.5–2× with contrasting hues; a hero with a cape or pauldron and a longer scarf.
  4. Rebuild the boss in one style (plates or ribs, outlined, shaded hammer and horn), grounded, with a contact shadow.
  5. Layer hit VFX: contact star, enemy flash, hero smear, debris chips, wall light pulse; vary the slash per combo hit.

## Round 7 (same references)
- **Verdict:**
  - Exploration won clearly (6.4 vs 4.8): layered fog, rim-lit moss edges, real depth.
  - Combat came within a quarter point. The critic would be "wowed, narrowly" by the cathedral mood,
    but the crawlers are "featureless purple lumps" and the ground band is a near-black slab.
  - The boss "looks like a regular encounter": one crescent, no boss attack effects, a mash-up of moss shell,
    bone ribs and orange rings, a flat grey hammer, all in one olive value range.
  - The catacombs frame has a dead lower third and a smeary fog background with no structure.
- **Top fixes:**
  1. Kill the dead lower third: walk line near 78% of the frame, a lit ground face with content, a lighter base value,
     a foreground silhouette layer.
  2. Spectacle on hits: sparks, impact lines, a fading slash trail; bosses need slam dust, shockwaves and projectiles.
  3. Enemies with legs, head and a weapon or claws, three value steps, a warm accent; the boss in one concept,
     3–4× the hero, with a bevelled hammer and eyes that cast light.
  4. Warm/cool value split: lighter, less saturated backgrounds, darker play layer, lanterns and candles throwing
     orange pools on the floor and characters.
  5. Catacombs background built from real shapes in parallax layers instead of noise fog.
- **Done:**
  - **Framing:** the camera sits higher, so the walk line is about 72% down the frame.
  - **Ground band:**
    - Soil under floors catches bounce light, which is smoothed sideways so walls cast no hard column.
    - The deep interior falls off later.
    - The vignette is gentler at the bottom.
  - **Hits:** thick impact rays thrown out along the blow, an accent ring, and two dithered afterimages trailing every slash.
  - **Boss slam:** rock chunks, flat light rays skimming the floor, dust walls, a flattened shock ring, and sparks kicked up
    along each rolling shockwave.
  - **The Warden in one concept:** a dark beetle knight with domed carapace plates (no orange rings, no rib stripes), a bone
    mask and horn, a moss back, and an iron maul.
    - It is drawn larger (2.15×, hitbox to match).
    - The maul is shaded across its face, with a specular rim, chipped edges and lit rivets.
    - Its eyes cast warm light.
  - **Enemies:**
    - The crawler stands high on jointed legs, with a lit plate crown and hooked bone pincers.
    - The hopper has a ridged shell, a toothed bone mask, horns, a heavy thigh and clawed feet.
  - **Warm/cool split:** lantern posts burn hotter and wider, and candle and feature lights are warm.
  - **Catacombs:** the ossuary nave (columns, pointed arches, masonry) now stands in front of the cave's near blobs.

## Round 8 (same references)
- **Verdict:**
  - Exploration won clearly.
  - Combat won for the first time: "cathedral arches and haze make the more cinematic frame".
  - The boss lost by a tenth of a point. The boss is a dark olive mass on an olive backdrop, its pale skull and horn stack on the
    hero and the impact flare, and the impact rays are thin.
  - The catacombs lost slightly. Every element sits in one violet value range, the enemy's fuzzy beige head looks placeholder,
    and the bottom 300px is empty floor.
- **Top fixes:**
  1. One complementary warm accent per scene: lamp and candle pools (#ffb04a) on floor and walls; three value planes.
  2. Make characters pop: rim light, a signature saturated colour (a glowing core on the Warden), a clean horned-skull head on
     the catacombs knight, a boss silhouette darker than the backdrop, secondary parts kept off the hero.
  3. Ground plane: less floor in frame, fade to dark under the walk line, roots, inlays and rubble, foreground silhouettes on the
     bottom edge.
  4. Heavier impacts: 3–5px tapered spikes, a white flash on the struck enemy, a different slash per combo hit.
  5. (References only) hard lamp discs, empty voids.
- **Done:**
  - Warm accent: every feature (lantern, candle cluster, brazier) now always throws a warm #ffa043 pool. Lantern pools are
    wider and stronger (r 290, i 2.0).
  - Warden: the carapace is darker and cooler than the olive backdrop (#141a1f / #26333a), with a domed chest plate, a
    glowing ember heart and ember spores as its signature colour. Single-dome pauldron and knee guard replace the stacked
    rings. A warm eye light sits ahead of the face. In the boss shot it lands facing away, so its skull no longer stacks on
    the hero.
  - Catacombs knight: a crisp horned-skull helm with jaw, teeth, sockets and glowing eyes replaces the fuzzy head.
  - Ground plane: the camera sits 4.5 tiles above the hero (the walk line is about 77% down). Under-floor rock fades to dark
    from 55 to 135px below the surface, with bounce light along the top edge. Bottom-edge foreground grass grows where solid
    ground lies just below the view.
  - Impacts: thicker tapered rays (5px along the hit, 3px across). Hits throw 8–11 rays and a ring. The Warden's slam throws
    long flat rays, rock chunks, dust walls and a ground ring. The third combo hit is a warm gold slash, 12% larger. Two
    afterimage frames trail every slash.
  - The white hit flash was tried for stills and rejected: it turned the characters into flat white silhouettes.

## Round 9 (same references)
- **Verdict: all four pairs won for the first time.**

  | Pair | Ours | Reference |
  |---|---|---|
  | Exploration | 7.5 | 5.0 |
  | Combat | 7.0 | 6.4 |
  | Boss | 7.75 | 6.0 |
  | Catacombs | 6.75 | 5.9 |

  - The critic praised the layered ruin silhouettes, haze shafts, rim light and the ornate HUD. On the boss it praised the
    huge silhouette, the radial ground burst and the warm-against-green split.
  - It said the reference games would not "wow" it next to ours in three of four pairs.
- **Left against our frames:**
  - The ground is a flat cracked strip with a 2px grass line.
  - Enemies read as simple blobs with yellow eyes.
  - The left half of the catacombs frame is empty haze.
- **Done:**
  - Floors have a ragged moss lip with a sunlit crown, a fringe that hangs 4–12px down the face with the odd long strand, lit
    flecks and a shadow line. Grass grows in clumps with bare stretches between.
  - Crawler and hopper shells are hand-shaded, overlapping armour segments: seam, lit leading lip, body, trailing shadow,
    crown light, a glint and two bristles per plate.
  - Their bone masks are shaded in steps, lit from the upper left. The hopper has a scowling brow.
  - Hanging chandeliers cast a warm (#ff9933-ish) pool and scatter a soft, dithered glow into the air around them (a new
    per-light `air` term in the composite). Candle clusters do the same, more faintly. The catacombs' cool violet now has a
    warm focal point.

## Round 10 (harder references: the strongest frames in the pool, plus a per-image wow verdict)
- **References:** a snowy carved-face cliff (exploration), a skeletal lightning boss (combat), a winged ice wraith under a
  gothic arch (boss) and a sunset ruined church (second biome).
- **Verdict: lost all four.**

  | Pair | Ours | Reference |
  |---|---|---|
  | Exploration | 5.6 | 7.8 |
  | Combat | 5.9 | 6.9 |
  | Boss | 6.3 | 8.0 |
  | Catacombs | 6.1 | 7.6 |

  Every reference got WOW; every one of ours got NOT YET.
- **Top fixes:**
  1. The hit flash is a white bloom blob that hides the enemy.
  2. The rock masses are one flat value with a uniform Voronoi crack net.
  3. The depth planes share one muddy hue, there is no landmark, and the fog columns are hard-edged.
  4. The hero dissolves into the background, and the enemies carry no threat.
  5. The floor eats 20–30% of the frame, there are no ambient particles, and the small railed floating chunks look like
     debug geometry.
- **Done:**
  - The impact now sits on the struck edge, not over the body: a small white core (8–13px), gold rays (#ffdb85) opening
    away from the body, directional sparks and shell chips, with a weaker light pulse. The crescent slash now reads as a
    shape, and the enemy stays visible.
  - Rock is now fitted stones of mixed sizes (30px blocks, a third split into 12px stones). Each stone has a 1px lit top
    edge and a stepped ramp lit from the upper left. Interiors fall into a mottled dark that deepens toward the centre,
    with faint 70px blocks for volume and no crack net.
  - Depth planes: far layers are lighter and cooler (haze 0.5, cool 0.8), mid layers in between, and near layers warmer and
    darker (a new `warm` tint).
  - The camera puts the walk line about 83% down the frame, so the floor takes roughly 15%.
  - Railings now appear only on ledges of thick ground, never on thin floating chunks.
  - 44 fine pale dust motes drift in every room, lit by the room lights, on top of each biome's own particles.
  - Hero: a brighter cloak and scarf, and a rim light that never drops below 0.52.
  - The exploration shot is now framed on the layered ruins of mossbound_10.

## Round 11 (same hard references as round 10)
- **Verdict:** won the boss pair; lost the other three.

  | Pair | Ours | Reference | Change since round 10 |
  |---|---|---|---|
  | Boss | 7.1 | 6.9 | up from 6.3 (won on the scorecard) |
  | Combat | 6.6 | 6.75 | up from 5.9 |
  | Catacombs | 6.4 | 7.4 | up from 6.1 |
  | Exploration | 5.4 | 8.0 | down from 5.6 |

  - The exploration loss is from the new framing: the hero floats over featureless silhouette blobs with nothing to see.
- **Top fixes:**
  1. Render the silhouette masses.
  2. One story landmark per screen, with a coloured light shaft.
  3. Give the enemies menace, not cartoon faces.
  4. A rendered floor lip and foreground silhouettes.
  5. 2–3 warm practical lights per screen against cool tones.
- **Done:**
  - **Landmarks:** a ruined gothic stained-glass window (`gfx/landmarkArt.js`), drawn as native pixel art.
    - Pointed equilateral arch, a rose with eight spokes, two mullions and transoms.
    - Leaded diamond quarries in amber, gold, the biome accent and rose. A few panes are broken out.
    - Mossy sill and shoulders.
    - A three-band, dithered shaft of light falls down and to the right.
    - One per ~45 tiles of room, in the tallest open air, with slight parallax, in front of the backdrop silhouettes and
      behind the terrain. Each carries a warm light with air glow.
  - **Warm practicals:** candle and brazier features are 40% more frequent.
  - **Framing:** bottom-edge foreground grass and ferns are 70% more frequent.
  - **Enemies:** the cartoon brow and round eyes are gone. Crawler and hopper have slanted dark sockets with narrow burning
    slits, and the crawler has a row of teeth.

## Round 12 (same hard references)
- **Verdict:** lost all four pairs. Every one of ours landed on side A, which made the set easy to tell apart.

  | Pair | Ours | Reference | Change since round 11 |
  |---|---|---|---|
  | Exploration | 5.4 | 7.5 | flat |
  | Combat | 6.25 | 7.25 | down from 6.6 |
  | Boss | 6.4 | 7.25 | down from 7.1 |
  | Catacombs | 6.0 | 7.4 | down from 6.4 |

  - Run-to-run variance is about ±0.7, so the drops on combat, boss and catacombs are within noise.
  - Enemies remain the most consistently named weakness: "toys", "cute", "plush".
- **Top fixes:**
  1. Give the enemies sharp, threatening silhouettes.
  2. Render the background masonry: varied stones, gaps, moss in the joints.
  3. Less fog; it flattens the mid-ground.
  4. Separate the boss's head from its shell.
  5. More dramatic boss attack VFX.
- **Done:**
  - **Enemies:** a new `spines()` helper draws back-swept thorns with one lit edge along each shell.
    - Crawler: five thorns and a hooked horn over a shaded bone mask.
    - Hopper: four thorns, horns swept back, fangs over the jaw.
    - Knight: shaded skull with angular sockets, burning slit eyes and a long fanged jaw.
    - Crawler and hopper are drawn about 15% larger (1.55 and 1.5).
  - **Fog:** banks are 22% thinner in every biome.

## Round 13 (same hard references; our frames split across sides A and B)
- **Verdict:** lost all four pairs, but combat came within 0.25.

  | Pair | Ours | Reference | Margin |
  |---|---|---|---|
  | Exploration | 5.6 | 7.25 | clearly |
  | Combat | 6.25 | 6.5 | slightly |
  | Boss | 6.25 | 7.0 | clearly |
  | Catacombs | 6.25 | 7.4 | clearly |

  - The critic called the window's light shaft "lovely".
  - It said the spiked beetle had "a goofy pumpkin face that kills any menace".
  - It called the boss "a blobby mascot" with "a stick-on root critter" for a head.
- **Top fixes:**
  1. Render the silhouette masses: a 4–5 step ramp, a lit top-left edge, clumps.
  2. Threatening enemies: angular shapes, visible anatomy, no round faces. Give the boss a readable head.
  3. One set-piece landmark per screen instead of plain brick backdrops.
  4. Complementary colour: cool shadows against warm lights, plus a saturated accent; more varied glass.
  5. Less dead ground at the bottom, detail in the floor face, and a sculpted boss bar.
- **Done:**
  - **Silhouettes:** the layer shader renders mid and near masses as lit volumes.
    - A stepped ramp from the edge facing the upper-left light (4 steps over 11px).
    - A teal-leaning shadow side.
    - Clump relief from two octaves of noise, with a bright crescent on each clump and a dark fold under it.
    - Interiors far from any edge deepen.
  - **Enemies:** the round bone masks are gone. A new `bugHead()` draws a low chitin wedge with a lit brow, a crease and a
    cluster of four burning eyes. The crawler keeps its pale hooked pincers. The hopper gets a gaping jaw with three fangs.
  - **Warden:** an angular bone skull sunk under a spiked carapace cowl that grows from the shell, with moss on its lip.
    - Slit eyes in the shadow of the brow, a fanged beak, mandibles.
    - A short horn hooked forward off the snout replaces the tall curling horn.
  - **Stained glass:** cobalt and crimson border bands frame warm amber and gold quarries. The rose has a cobalt and
    crimson heart in a warm ring. Each lancet throws its own colour of light. Border glass glows at two-thirds strength.
  - **Floor face:** roots are thicker and two-toned, buried bones are more common, and rubble is packed under every walk
    line. The camera sits the walk line about 86% down the frame.
  - **Boss bar:** 9px layered blood fill with a running glint and a pale chip trail, a studded double bone frame, horned
    diamond end caps, and the name on a framed ink plate.

## Round 14 (same hard references; ours on sides A, A, B, B)
- **Verdict:** lost all four pairs.

  | Pair | Ours | Reference | Margin |
  |---|---|---|---|
  | Exploration | 5.6 | 7.8 | clearly |
  | Combat | 6.1 | 7.3 | clearly |
  | Boss | 6.0 | 7.75 | clearly |
  | Catacombs | 6.3 | 7.6 | clearly |

  - My round 13 clump relief spread over whole walls and read as "one repeated stone-noise texture that looks procedural".
  - The critic called the window "a checkerboard", "reused across scenes", and the Warden "a mismatched assembly … a toy
    robot".
- **Top fixes:**
  1. Calm the backdrops: far plane lighter and hazier, near plane darkest, no stamped noise.
  2. Value separation (dark gameplay rock, lifted backdrops) and a cool counter-hue against the warm lights.
  3. Sprite fidelity: a 4–5 tone hero cloak with a lit edge; one coherent organic boss with no box head or porthole.
  4. Vary the moss shapes; anchor or remove the floating skull rocks.
  5. Figurative, unique stained glass with thick leads and desaturated jewel tones.
- **Done:**
  - **Backdrops:**
    - Clump relief now appears only in a band about 14px wide along each silhouette edge, never on broad faces.
    - The far plane has no relief and is lifted 12%. The near plane is darkened to 0.5.
    - Mottling is roughly halved everywhere.
  - **Values and hue:** the gameplay rock body is 20% darker, so only its lit rim and moss lip carry light. The mossbound
    cool hue is now a clear teal, and the split tone is stronger (0.7).
  - **Hero:** a shaded hem band, a lit shoulder panel with a highlight edge, a lit hood crown, and a shadow under the hood
    rim.
  - **Warden:** one material language throughout.
    - A four-step shell dome with radiating growth ridges and worn glints; a stepped breastplate.
    - Irregular moss growth: 14 clumps of varied size in three values, strands of varied length, fern fronds, three
      spores.
    - The ember heart shows only through a jagged glowing split in the breastplate; no round porthole.
    - Weathered grey bone, a shaded and cracked cranium with moss grown onto it, a hooked beak-like snout, and angled
      eyes.
  - **Floating islands:** buried bones appear only in broad ground, so small floating rocks no longer carry skull icons.
  - **Stained glass:**
    - 2px leads on a 13px quarry grid; glass desaturated 20%.
    - The centre lancet holds a haloed robed figure with folds and hands. It holds a sword, a lantern or an open book,
      chosen per window.
    - A leafed vine climbs each side lancet.
    - The rose has 6, 8 or 12 spokes per window. The robe is cobalt, crimson or the biome accent.

## Round 15 (same hard references; ours on sides B, A, A, A)
- **Verdict:** lost all four pairs. Combat was the closest.

  | Pair | Ours | Reference | Margin |
  |---|---|---|---|
  | Exploration | 5.8 | 7.9 | clearly |
  | Combat | 6.4 | 6.8 | slightly |
  | Boss | 6.1 | 7.5 | clearly |
  | Catacombs | 6.1 | 7.9 | clearly |

  - The critic called the window "gorgeous".
  - The losses came from flat back walls, placeholder-looking blob masses, the boss melting into a wall of the same hue, a
    generic white ray burst, a pale hard-edged slab (an over-lifted far layer), and the same window appearing in two
    frames.
- **Top fixes:**
  1. Paint the backgrounds and add one large landmark set piece per scene, like the reference's giant faces.
  2. Rebuild the blob masses.
  3. Hero and enemy value and detail; separate the boss from the wall and scale it up 30–40%.
  4. Break the ruler-straight floors.
  5. Remove the artefacts and the repetition; give the VFX shape and colour.
- **Done:**
  - **A second landmark, the weeping statue** (`buildStatue`), a colossal hooded mourner drawn as native pixel art:
    - a pointed cowl and a capelet draped low over the shoulders with a scalloped hem and creases, casting a shadow on
      the robe;
    - a pale mask deep in the cowl with downcast eye slits, and two thin glowing tears in the biome glow colour running
      down the robe;
    - praying hands on the hilt of a downturned sword;
    - a cylinder-shaded robe with tapering folds;
    - a notch broken from the cowl, cracks, moss on every upward face, and a moulded plinth.

    Statues and windows alternate along each room, offset per room. The second-biome frame now stands under a statue
    in `catacombs_14`, so no window repeats across frames.
  - **Boss:** the Warden is drawn about 19% larger. A warm, wide backlight with air glow sits behind it, so its
    silhouette separates from the wall.
  - **Slam VFX:** the fan of eight white rays is now two amber rays skimming the floor, 26 spores in the biome glow
    colour drifting up, and a second wave of heavy floor slabs.
  - **Artefacts:** the far plane is no longer lifted and is hazed more (0.62), which removes the pale slab. The window's
    light shaft fades over its outer third instead of having hard sides.

## Round 16 (same hard references; ours on sides B, A, B, A)
- **Verdict:** lost all four pairs. Combat was nearly a tie, and the critic rated the reference combat frame "NOT YET".

  | Pair | Ours | Reference | Margin |
  |---|---|---|---|
  | Exploration | 5.9 | 7.4 | clearly |
  | Combat | 6.5 | 6.6 | slightly |
  | Boss | 6.25 | 7.0 | clearly |
  | Catacombs | 5.5 | 7.5 | clearly |

  - Praised: our fog, god-rays and chandelier glow ("lovely"); the slashes.
  - Losses: flat two-tone characters with black outlines, uniform brick fields, a thin grass line as the floor, flat
    midground values, screen-door dither in light shafts, a statue with ruler-straight folds, a box-shaped boss hammer,
    and a bare HUD counter row.
- **Top fixes:**
  1. Real material ramps on characters, coloured selective outlines, a bigger hero with a shaded mask and eye glint.
  2. Break up flat brick fields with value gradients and ground occlusion.
  3. Thicker ground and dark framing foreground.
  4. Value hierarchy (lighter far, darker near) and clean light bands instead of dither.
  5. Hand-crafted landmarks with floor light, heavier impacts, and a backing plate for the HUD counters.
- **Done:**
  - **Selective outlines** (`Raster.selout`): every outline pixel on the hero and the enemies takes a dark tint of its
    brightest neighbour instead of flat black.
  - **Hero:** drawn 20% larger (`HERO_K` 1.8); a shaded hem band and lit shoulder panel on the cloak; the mask has a
    shaded far edge, a white crown and a warm eye glint that glows.
  - **Statue:** sculpted S-curve folds with a lit lip, a groove and a five-pixel shadow ramp; chipped edges on every
    face; the tear streams now cast a pool of light on the floor below. Windows cast cobalt and crimson pools too.
  - **Values:** the midground is dimmed to 0.74 and the near plane to 0.46, and shaded layers darken toward the bottom
    of the screen, so far stays light and near goes dark.
  - **Light bands:** air glow and the window shafts now step in three clean bands with almost no dither.
  - **Boss maul:** a hewn, warm stone block with bitten edges, weathered strata and an ember fault that echoes the
    Warden's chest.
  - **HUD:** an ink plate with bone hairlines and a pointed tail carries the rosary and shard counters and the ability
    glyphs.
  - **Shot set:** the second-biome frame stages a fight on the floor under the statue in `catacombs_14`.

## Round 17 (same hard references; ours on sides B, A, B, B)
- **Verdict:** lost all four pairs, but every gap narrowed. Catacombs closed most: 5.5 vs 7.5 became 6.4 vs 7.1.

  | Pair | Ours | Reference | Margin |
  |---|---|---|---|
  | Exploration | 5.8 | 7.6 | clearly |
  | Combat | 6.3 | 7.1 | clearly |
  | Boss | 6.4 | 7.6 | clearly |
  | Catacombs | 6.4 | 7.1 | clearly |

  - Praised: the violet mood and the weeping statue as a focal point; fog and chandelier light; the boss bar.
  - Losses: the hero's blade crossing the mask, a rigid horizontal scarf, a one-line floor, flat brick fields, enemies
    lost behind the slash, floating rocks with no reason to float, and a rainbow lens-flare ring left of the statue.
- **Top fixes:**
  1. Redraw the hero: blade never across the mask, a tapered scarf with secondary motion, grounded with a contact
     shadow.
  2. Break up flat brick fields and blob masses.
  3. A real 16–32px ground band and a dark framing foreground.
  4. Bigger, readable enemies and heavier impacts.
  5. Remove the artefacts; anchor floating rocks.
- **Done:**
  - **Rainbow ring fixed:** the air glow was banded per colour channel, so the red, green and blue steps fell at
    different radii and the hue shifted ring by ring. It is now banded by brightness and keeps its hue.
  - **Hero:** the blade is lowered at rest, trails low behind while running and falling, and winds back low behind
    the hip before a slash, so it never crosses the mask. The scarf is a tapered four-segment cloth with a second,
    shorter tail; it hangs at rest, streams out in motion, and bends in an S. The eye sits in a deep oval socket. A
    contact shadow sits under the hero's feet and shrinks with height.
  - **Ground band:** every floor now has a course of fitted kerb stones 12–16px tall under the moss lip: lit tops,
    worn faces falling to a shadowed foot, a lit left face, the odd crack and gaps. True depth comes from probing up
    for the air, because the smoothed edge distance saturates a few pixels in.
  - **Masonry:** stones of three lengths per course, fallen stones (a dark recess with a lit sill), hairline cracks,
    water stains, moss on top faces with hanging strands, a lit left and shaded right face on piers, and footings
    that darken toward the ground.
  - **Floating rocks** hang from the room's ceiling on pairs of heavy chains (never rock to rock).
  - **Foreground framing:** more fern silhouettes rise over the bottom edge and more vines hang in front from
    ceilings.
  - **Enemies:** drawn and collided about 13% larger. Any body that spawns overlapping rock is nudged to the nearest
    free spot; this fixed 14 pre-existing spawns that overlapped rock.

## Round 18

- **Result (ours / reference):**

  | Pair | Ours | Reference | Verdict |
  |---|---|---|---|
  | Exploration | 6.4 | 7.9 | lost |
  | Combat | **6.9** | 6.4 | **won** |
  | Boss | 7.1 | 7.7 | lost |
  | Catacombs | 6.7 | 7.5 | lost |

  - First outright win (combat). Praised: the slash VFX, the kerb-stone ground band, the stained-glass landmark.
  - Losses: the Warden was flat navy with only 2–3 tones, and the beetle enemies were recolours of one shape;
    mid-distance masses were flat blobs; smooth light shafts; boss name rules showed through between words.
- **Top fixes:**
  1. Repaint the Warden and beetles at environment detail level, with hue-shifted shadows and silhouettes that
     differ per biome.
  2. Ground variety: a lit top edge and a darker second course.
  3. Shade the mid-distance masses.
  4. Lamps and candles should light floor and walls; step the light shafts into dithered bands.
  5. Heavier hit VFX; fix the boss name plate.
- **Done:**
  - **Warden:** six-step shell ramps running from bone-grey highlights to violet-black shadows, violet-shifted
    carapace, two riveted iron bands bound around the stone maul, and a stronger warm rim along its back.
  - **Beetles:** each biome now has its own silhouette: thorned grub (Mossbound), bone louse with a curled stinger
    and ribs (Catacombs), mushroom crop on its back (Fungal Grotto), low flat isopod with a tail fan and feelers
    (Cistern), ice-shard growths (Archive), and a horned rhino with glowing furnace vents (Foundry).
  - **Ground band:** kerb stones are now a jittered Voronoi course with chipped corners and jagged partial cracks,
    plus a darker second course under it.
  - **Light:** lamps pool light on the floor; candle features light walls; the air glow around lamps is dimmer and
    dithered between bands so it no longer reads as rings; light shafts step in four dithered bands. Background
    light pickup raised from 0.25 to 0.34.
  - **Hits:** embers arc up and fall away from each impact, and a ground hit kicks a dust puff from under walkers.
  - **Boss plate:** the name sits on a taller plate and its rules no longer show between words.

## Round 19

- **Result (ours / reference):**

  | Pair | Ours | Reference | Verdict |
  |---|---|---|---|
  | Exploration | 6.6 | 7.8 | lost, clearly |
  | Combat | 7.1 | 7.3 | lost, barely |
  | Boss | 6.5 | 7.8 | lost, clearly |
  | Catacombs | 6.6 | 7.7 | lost, clearly |

  - Praised: the stained glass, god rays and fog.
  - Losses: the hero hanging in mid-air in two frames, a navy cloak lost against the background, and an "emoji"
    mask; the Warden as a collage of parts (a fan of spider legs, dangling claws); the catacombs louse reading as a
    teapot (handle-loop tail, spout pincers); two crawlers piled into one shape; single-hue washes; the same slash
    in every frame; a dot-screen halftone on the light; a plain boss bar.
- **Top fixes:**
  1. Ground the hero; a stronger rim and cloak ramp; a mask with character.
  2. Redesign the Warden around one mass with a clear head and planted legs. Give the louse a creature
     silhouette. Space enemies apart.
  3. Separate depth planes: a lighter, lower-contrast far background and a complementary accent per biome.
  4. Heavier, more varied hit VFX.
  5. No halftone; a grounded floor band; an ornate boss bar.
- **Done:**
  - **Hero:**
    - Runs on the floor in the exploration frame and strikes from the floor beside the boss.
    - The cloak is a step lighter and the rim light is stronger.
    - A red war-mark runs down the mask from the eye.
  - **Halftone removed:** surface lighting steps cleanly, with dither only at a step's edge. Light shafts step in
    four clean bands. The air glow around lamps is smooth (hard bands made visible discs).
  - **Warden:**
    - The radial "spider leg" ridges are replaced by contour growth rings with a lit lip.
    - The dangling mandibles are now a short tusk.
    - The feet grip the floor with bone claws, and the near leg has a lit front edge.
  - **Louse:** its tail is a thick, segmented scorpion arch over the back with a bone barb aimed forward; short
    mandibles replace the pincers.
  - **Depth:** far layers take more haze (0.62 to 0.68) and mid layers more (0.25 to 0.36).
  - **Boss bar:** gilt rules with highlights, scrollwork curling off the rules, and a gilt crest with a blood gem
    under the centre.
- **Still open:** a complementary accent per biome; varied slash shapes.

## Round 20

- **Result (ours / reference):**

  | Pair | Ours | Reference | Verdict |
  |---|---|---|---|
  | Exploration | 6.6 | 7.4 | lost, clearly |
  | Combat | 7.2 | 7.4 | lost, barely |
  | Boss | 7.3 | 8.1 | lost, clearly (up from 6.5) |
  | Catacombs | 6.4 | 7.4 | lost, clearly |

  - Praised: the boss bar and name plate, the hanging masonry, the lamp glow and the fogged aqueduct.
  - Losses:
    - The catacombs read as the first biome with a lavender filter: the same lamps and candles, and a statue whose
      face was a black ring.
    - The Warden's shell looked airbrushed, and its hammer handle came out from under the jaw with no arm.
    - The stills showed no hit flash or impact star.
    - The stained glass looked pasted in, with stripe-like light under it.
    - A monotonous ground strip.
    - "342 |3" read as "342 13", and the orb looked like empty glass.
- **Top fixes:**
  1. A real kit for the second biome, and a crisp statue.
  2. One rendering rule for every enemy: hard clusters, a readable arm on the weapon.
  3. Hit impact: a white flash, a big impact star, varied slash shapes.
  4. Set the window into masonry, desaturate and grime it, and use soft rays with coloured floor light.
  5. Ground and mid-ground variety; HUD fixes.
- **Done:**
  - **Hits:** a struck body blanches almost white and fades over the next frames (stills show the fade). The impact
    star is twice the size and holds for 0.11s, with a second gold star turned 45°.
  - **Warden:**
    - The shading noise is grouped into 4×3 clusters, and the per-pixel speckle pass is off for bosses (it is
      2×2-clustered on regular enemies).
    - The maul is held by a bent arm: shoulder, elbow guard, and a gauntleted fist round the haft, with a pommel.
  - **Stained glass:**
    - Set into a ruined running-bond wall with stepped broken tops, crumbled flanks and moss.
    - The glass is desaturated, with soot low and in patches and more broken panes.
    - The shaft is one warm wash in five soft steps (no per-lancet stripes), and the coloured floor pools are
      stronger.
  - **Catacombs:**
    - Lamps and candles burn witchfire green, the complement of the violet, and light the floor in it.
    - The statue has a pale, lit face: closed eyes, brow, nose ridge and mouth.
    - The robe is in clean bands with broad folds instead of 1px scratches, and the tears are 2px wide.
  - **HUD:** the silk orb is a deep, glowing violet liquid with a bright meniscus and sparks (no diagonal stripes).
    The shard icon is a faceted crystal.
- **Mid-ground masses:** stronger lit-edge and ridge values (three clear values) and a thin haze-lit rim along
  their top edges.
- **Still open:** ground-strip variety.

## Round 21

- **Result (ours / reference):**

  | Pair | Ours | Reference | Verdict |
  |---|---|---|---|
  | Exploration | 6.4 | 7.4 | lost, clearly |
  | Combat | 6.6 | 7.1 | lost, barely |
  | Boss | 6.75 | 7.25 | lost, clearly |
  | Catacombs | 6.0 | 7.6 | lost, clearly |

  - Praised: the window as a focal point, the mood, the boss bar and name plate.
  - Losses:
    - A pillow-shaded boss that looked like a downscaled render.
    - Enemies with "clip-art triangle" seams.
    - Bloom blobs hiding the hit.
    - A floor strip over a black void.
    - A dark-blue hero lost on dark green.
    - A dead left third in the exploration frame.
- **Top fixes:**
  1. The hero: lighter cloak, rim, ragged hem, detail.
  2. One crisp rendering rule for enemies: hand-placed clusters and light from the key light; a real skull with
     sockets; tufted moss.
  3. Designed hit shapes; cap the bloom.
  4. A floor with strata, not a black fill.
  5. A value hierarchy, and a secondary light in the left third.
- **Done:**
  - **Shading model:**
    - The edge-distance `form()` pass, which produced the pillow look, is now a narrow bevel (4–5px): only edges
      facing toward or away from the light change.
    - `ramp()` follows the light direction instead of the outline.
    - Plate seams bow round the dome, and only the seams go black (no dark wedges).
    - Beetle legs come out from under the shell instead of crossing it as chevrons.
  - **Warden:** the eyes are ember cores burning inside the sockets, and the moss is tufts of strands on a
    shadowed base.
  - **Hits:** one crisp impact star at 14–20px (was 19–28 plus a second star), so the bloom no longer hides the
    target.
  - **Ground:** wavy soil strata under the kerb, each with its own value, a dark seam and a lit lip; the fade to
    black starts deeper.
  - **Hero:** the cloak is a step lighter, with four torn hem tails of different lengths that trail in motion, and
    a lit blade tip.
  - **Secondary lights:** hanging cages carry a burning lantern (witchfire in the catacombs) with its own light.
    Their flicker is deterministic, so adding them does not reshuffle the room's random layout.

## Round 22 (key BAAB)

- **Scores, ours vs reference:**
  | Frame | Ours | Ref |
  |---|---|---|
  | Explore | 7.0 | 7.6 (the critic called it "barely" the weaker) |
  | Combat | 6.9 | 7.1 (barely) |
  | Boss | 6.8 | 7.6 |
  | Catacombs | 6.4 | 7.6 |
- **Verdict:** NOT YET. The exploration and combat frames are close; the boss and the second biome still lose.
- **Top fixes:**
  1. Repaint the boss body: hard ramps and plates, moss texture, one clear skull, a thick arm.
  2. Flat background fills need depth layers and weathering.
  3. Make the statue the centrepiece: wider, glowing tears with a pool; anchor the floating cube.
  4. Crisp hit shapes instead of bloom blobs.
  5. Floor variation and foreground framing.
- **Done:**
  - **Warden:** the shell is cut into bowed plates with jagged cracks (dark gap, lit lip) and chipped notches;
    the growth-ring lines are gone. The arm is thicker. The pauldron is three overlapping lames with a lit top
    edge, a dark under-lip and a rivet.
  - **Hits:** the impact star is smaller (11–16px), with a smaller ember burst and a softer light pulse.
  - **Floaters:** a floating island with no ceiling above it now hangs on chains that run up out of the room,
    so nothing floats unsupported.
  - **Statue:** the tears are 3px wide and gather in a glowing pool on the plinth.

## Round 23 (key AAAB)

- **Scores, ours vs reference:**
  | Frame | Ours | Ref |
  |---|---|---|
  | Explore | 6.6 | 8.2 |
  | Combat | 6.75 | 7.6 |
  | Boss | 6.4 | 8.2 |
  | Catacombs | 6.6 | 8.2 |
- **Verdict:** NOT YET.
- **Top fixes:**
  1. The hero has no attack pose: the sword hangs back while the arc floats in front.
  2. Enemies mix rendering styles (a speckled boss shell next to flat polygons).
  3. The floor is one tiled kerb strip in every biome.
  4. Backgrounds are flat planes under smooth haze.
  5. Repeated props that hang from nothing.
- **Done:**
  - **The swing bug:** the hit-stop froze the hero on the backswing frame, so every hit showed the blade pointing
    behind the hero while the arc sat in front. The ground slashes now start with the blade already out along the
    arc, with a lunge. The rising combo cut has its own animation (`slash2`) that matches the gold arc. The arc is
    drawn between the enemies and the hero, so the blade leads its own smear.
  - **A comment-swallow bug:** the hit sparks had been commented out by an inline comment; they are back.
  - **Enemy surfaces:** the per-pixel speckle on shell plates and the 2×2 material speckle on bodies are gone, so
    every enemy shares one clean cluster rule.
  - **Warden:** the moss is one draped mantle with a ragged top edge, a shadowed underside, drips and lit clumps
    (it was a row of stacked discs). The brow is two ridges over two sockets, not a black band.
  - **Floors per biome:** catacomb ashlar with a cut moulding, cistern brick with algae, archive slabs with a
    frosted lip, foundry plates with rivets, and a bare root mat in the fungal grotto. Every 176px run may have a
    broken stretch where the kerb is missing and the stones beside it have sunk, and runs step by a few pixels.
  - **Stills:** the shot set catches the hit flash later in its fade, so struck bodies keep their shading.

## Round 24 (key BBAB)

- **Scores, ours vs reference:**
  | Frame | Ours | Ref |
  |---|---|---|
  | Explore | 5.5 | 8.0 |
  | Combat | 6.0 | 7.5 |
  | Boss | 6.25 | 8.0 |
  | Catacombs | 5.75 | 7.6 |
- **Verdict:** NOT YET.
- **Top fixes:**
  1. The hero has no presence: a dark navy smudge with a scarf like a rigid rod.
  2. The boss is the same value as the arches behind it.
  3. Backgrounds are flat fills.
  4. A ruler-straight floor line and no foreground.
  5. Hits read as soft bloom blobs.
- **Done:**
  - **A real bug:** the frame loop never clamped a negative dt, so a frame stamped before the previous one ran the
    game backwards. After a long first load that reversed fades and lights: the exploration shot (always the first
    frame after page load) was being captured half-faded, which explains the "crushed black left half" and the
    "unlit lantern" from several rounds. dt is now clamped at 0.
  - **Hero:** the cloak is a step lighter, the rim is stronger (floor 0.78), and at speed the scarf droops and
    ripples as it trails instead of standing out like a rod.
  - **Warden:** the shell plates are a step darker, so the lit silhouette separates from the olive arcade.
  - **Floor:** low turf mounds rise along every floor, so the walk line is not a ruler.
  - **Foreground:** the grass and fern silhouettes at the bottom of the frame now sit higher and taller.
  - **Hits:** the slash arc's bloom is lower, so the crescent keeps a hard shape.

## Round 25 (key AABA)

- **Scores, ours vs reference:**
  | Frame | Ours | Ref |
  |---|---|---|
  | Explore | 7.5 | 8.0 |
  | Combat | 6.75 | 7.5 |
  | Boss | 6.9 | 8.0 |
  | Catacombs | 6.5 | 8.0 |
- **Verdict:** NOT YET. The best round so far; the exploration frame (no longer caught half-faded) came within half a
  point.
- **Top fixes:**
  1. The boss's moss is the same hue and value as the lit arches behind it.
  2. Enemies overlap the hero, so the hit can't be read.
  3. The second biome is a palette swap, and its green lamp fog clashes.
  4. Flat floors and window openings.
  5. Dark vertical streaks on the ground under the actors.
- **Done:**
  - **Streaks:** they were the foreground grass blades raised in round 24. They read as artefacts, so they are back
    below the frame.
  - **Boss fights:** the backdrop sinks by 30% while a boss is alive, so the boss owns the frame. The Warden's moss
    is a cooler, bluer green that no longer matches the warm arches.
  - **Catacombs:** the flames are warm amber again (violet's complement) instead of the green witchfire.
  - **Candles:** the flames are teardrops three pixels wide, so a lit candle reads as lit.
  - **Staging:** the shot set places the hero at the slash's reach instead of inside the enemy.

## Round 26

- **Key:** ABAA. **Scores (ours / reference):** explore 6.8 / 7.75, combat 6.7 / 7.5, boss 6.9 / 7.9,
  catacombs 6.4 / 8.0. The reference still wins all four pairs.
- **Top fixes asked for:**
  1. Mixed pixel density between the hero, the enemies and the tiles.
  2. Flat backgrounds and flat sky fills.
  3. Weak value separation between the play plane and the backdrop.
  4. Weak enemy art.
  5. The slash looks like a brush stroke, and the chandelier, cage lantern and candles look unlit.
- **Done:**
  - **Lights:** the chandelier and the cage lantern carry a dithered halo and light the air around them. The
    slash glow is toned down (glow 0.13), and the stained glass is less saturated.
  - **Hero:** the procedural placeholder is replaced by the player's own Seeker (Bone-Painted) sheets at 3x
    source scale, which also fixes the mixed pixel density (`mv/tools/build_hero.py`; the art is gitignored
    because its license forbids redistribution).
  - **Room-kit v2 follow-up:** islands and shaft ledges leave at least 3 tiles of air above a floor, so the
    2-tile pinches drop from 326 to 6. The camera frames the hero just below the middle of the screen, as
    Silksong does.
  - **Atmosphere:** depth motes in front of and behind the play plane, falling leaves in the mossbound
    zone, embers rising off flames, and the hero's own particles (footfall dust, dash embers, wall-slide
    grit). The hero gets a soft bloom halo, and the vignette closes in toward the corners.
