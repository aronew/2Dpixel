# Vaelora roadmap

Work one item per loop iteration: implement it, screenshot it, run the blind critic against the
Emberville references (see CLAUDE.md, "The benchmark"), fix the top issues, then commit.

## Done
- [x] 1. Wanderer and the Choir enemies in-engine: PixelLab chibi sprites (8 directions, idle and walk/run)
- [x] 2. Twin-stick controls: move, aim, Anima bolts, wing-dash with i-frames, collision, pixel-snapped camera with room framing
- [x] 3. Combat feel: hit flash, knockback, hit-stop, trauma shake, merged damage numbers, slash and muzzle VFX, light pulses, a red "!" when an enemy notices you (no red attack telegraphs, by the user's request)
- [x] 4. Enemy roster: acolyte, penitent, imp, biter, spitter, Carapax elite
- [x] 5. Procedural Spire floors: rooms with an MST plus loops, a cavern per floor, terraces, water and fords, gates, flagstone zones
- [x] 6. Loot: rarity tiers, beams, affixes, inventory and equipment UI
- [x] 7. Progression: XP, levels, perk cards, Q/E/R skills that cost Anima
- [x] 8. Boss: the Alchemist (multi-phase, intro, arena)
- [x] 9. Hub town Vaelora: restorable buildings, Rootlings, keepers, the portal to the Spire
- [x] 9b. Building interiors (hall plus two wings, Emberville-style walls), title screen, pause and settings, save
- [x] 9c. Everything is breakable (props shatter into sprite chunks); enemy deaths shatter the body and release Anima souls
- [x] 9d. Pacing: roaming camps in open rooms, only 1–2 lockdown arenas per floor, treasure and quiet rooms

- [x] 9e. QA pass and fix pass 1 (see `docs/QA_REPORT.md`): stair never spawns in a wall, every room is reachable (fords are laid where water cuts ground off), lockdown gates always seal, no death-skip on the stair, GPU textures freed on every transition, props can't wedge the hero into walls, autosave plus validated save loading, input buffer for dash, melee and skills, focus-loss key release, window resize, guarded frame loop. Regression checks live in `tools/qa/`.

- [x] 9g. Skills and menu from the 1 Dec feedback: Tide Lance is a fat channelled beam, Prism Orb fires fast, anchors, pulls and detonates; title screen has painted key art, a native-pixel wordmark and a list menu.

## In progress (1 Dec feedback round; these come before everything below)
- [x] F1. Town rebuilt to the user's references: bigger, terraced, water, dense props, life.
- [x] F2. Interiors rebuilt: dense, cosy, rich back walls.
- [x] F3. Vat Depths rebuilt as the teal alchemy lab with a story: rescue objectives, memory fragments, pre-placed defenders instead of waves, front-facing props, Vexari Warden replaces the Carapax, bigger floors.
- [x] F4. Audio: ElevenLabs SFX for every action, four music loops, Web Audio engine, volume settings.
- [x] F5. Blind critic round on town, interior, dungeon and title against the Emberville and user references; fix until we win or tie.

- [x] F6. Critic round 9 fixes. Town: restored-state ambient is too bright so lanterns and the fire cast no pools; carts, trough and benches are drawn three-quarter (regenerate front-facing); plaza is mirror-symmetric; hero needs a rim light on dark cobble. Dungeon: rooms float in black void (thicker dressed walls, bigger rooms in frame); teal tile floor is a uniform grid (break with cobble, cracks, stains, drains); vats barely light the room; room centres are empty; nothing moves (bubbles, drips, steam, leaking fluid).
- [x] F7. Secret rooms, pressure plates, side launchers, story-ordered sections with wards, QA probes updated.
- [x] F8. Round 10 leftovers: hero is too dark on dark floors in every scene (rim light or outline); objectives panel covers scenery (frame and shrink it); interiors waste about a third of the frame on black void and the wings are underlit; lamp posts still pool weakly; corridors are mostly void; wards on every doorway are heavy-handed and not on the minimap; sounds for keys, locks, spikes, plates, wards and secrets; boss floor with wards untested; autopilot does not understand wards.

- [ ] F11. Redesign the dungeon as an open corrupted district (see CLAUDE.md, fifth message of 1 Dec): open ground with organic black-topped masses, water and paths; enterable ruined houses holding the tight interiors; sections joined by doors; sparse deliberate props; distinct identity per section. Do this directly, not through agents.
- [ ] F12. Town as an actual town (refs/user/13.png): streets lined with buildings, each with a signature feature and fenced yard, paved lanes; more buildings, fewer loose props. Do directly.
- [ ] F10. User feedback (overrides critics): far fewer, purposeful props in rooms and town; fewer hazards placed only at chokepoints and in designed gauntlets guarding rewards; one goal at a time with a reason, as one story.
- [ ] F9. Round 11 fixes (do NOT add clutter; see F10). Dungeon (lost 6.5 vs 7.2): the teal-tile and cobble patches alternate at high contrast everywhere and read as noise, so consolidate into deliberate tiled zones; the room is evenly lit, so let vats pool cyan, corners fall dark and add one strong warm counter-light; nothing alive in the start frame (captives or idle keepers in view, moving things); objectives panel still covers about a fifth of the playfield (smaller, left-aligned text, collapse finished lines); the leak stream ends on the hero's head at spawn. Town (won, "good, not impressive"): lanterns and fire still do not visibly pool on the cobbles at restored brightness; mixed pixel density between houses/trees and props; repeated sack, barrel and pot piles; hero halo muddies the silhouette on bright ground. Interior (won, "impressive"): rooms float in black void like a dollhouse cutaway; hero is dim at the entry; side rooms have thinner back walls and dead floor. Sounds for keys, locks, spikes, plates, wards and secrets.

## Next
- [ ] 9f. QA leftovers: enemy pathfinding and line of sight (m13), gamepad menus (m16), a real stair object instead of bare rings, floors beyond 3 and a difficulty curve across runs
- [ ] 10. Biomes 2–3: Blighted Mire, Deep-Glow Caverns (tilesets, props, enemy variants, a tethered Vexari or Orun boss)
- [ ] 11. Audio: SFX for every hit, break and death, plus music (PixelLab has music and SFX generation)
- [ ] 12. A run summary screen, and more hub-upgrade depth (vendors with stock, a stash, a kitchen)
- [ ] 13. Exploration rewards: secret rooms, shrines with buffs, lore pages (memory fragments from LORE.md), elite packs with modifiers
- [ ] 14. Controller polish, a settings audit, performance pass (particle counts, dormant enemy cost)
- [ ] 15. Re-run the critic loop on the newest builds (the last critic round predates interiors, breakables and the pacing changes)

## Critic log
- Round 7: our dungeon frame beat the Emberville reference in pair 0 (6.5 vs 5.5), winning on environment, props and lighting. Pair 1 was lost to the Spider Matriarch boss shot. That led to the Carapax elite, room-framing camera, wall-top rubble and no-repeat set pieces.
- Round 8: won pair 1 (6.6 vs 6.1, lighting 8 vs 4). Narrowly lost pair 0 (6.3 vs 7.0) on empty southern floors. That led to southern cover stubs, puddles, grates, loose clusters, a player foot ring, stronger muzzle bursts, Carapax eye light, darker ambient and minimap enemy dots.
- Round 9 (1 Dec, blind, against the user's references 5, 1 and 4): village plaza lost narrowly (7.1 vs 7.3, beaten on lighting 6 vs 8.5); riverside camp won (7.1 vs 6.7, on atmosphere and environment); Vat Depths start hall lost (6.8 vs 7.4, on composition, empty floor and void). Fix list is item F6.
- Round 10 (1 Dec, blind, against the user's references 5, 4 and 3): won all three. Village plaza 7.3 vs 7.0, Vat Depths start hall 7.5 vs 6.6 ("good, bordering on impressive"), tavern interior 7.3 vs 6.7 ("the most charming frame of the six"). Not yet "wowed": the common complaint about ours is the hero reading as a dark blob. Fix list is item F8.
- Round 11 (1 Dec, blind, same three references): tavern interior won 7.6 vs 6.4 and was called "genuinely impressive, I would stop scrolling for this"; village plaza won 7.3 vs 6.6 ("good, not impressive", flat lighting); Vat Depths start hall lost 6.5 vs 7.2 (noisy floor, even lighting, static, oversized objectives panel). Fix list is item F9.
