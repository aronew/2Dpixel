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
- [x] 9e. Chunk-and-socket floors (from the chunk-dungeon-kit skill): original chunk library, linear regions joined by A* corridors, loops, a WFC border fill; camps from spawn areas and Small/Medium/Big groups; pooled drop tables with quality weights; difficulty presets

## Next
- [ ] 10. Biomes 2–3: Blighted Mire, Deep-Glow Caverns (tilesets, props, enemy variants, a tethered Vexari or Orun boss)
- [ ] 11. Audio: SFX for every hit, break and death, plus music (PixelLab has music and SFX generation)
- [ ] 12. A run summary screen, and more hub-upgrade depth (vendors with stock, a stash, a kitchen)
- [ ] 13. Exploration rewards: secret rooms, shrines with buffs, lore pages (memory fragments from LORE.md), elite packs with modifiers
- [ ] 14. Controller polish, a settings audit, performance pass (particle counts, dormant enemy cost)
- [ ] 15. Re-run the critic loop on the newest builds (the last critic round predates interiors, breakables and the pacing changes)

## Critic log
- Round 7: our dungeon frame beat the Emberville reference in pair 0 (6.5 vs 5.5), winning on environment, props and lighting. Pair 1 was lost to the Spider Matriarch boss shot. That led to the Carapax elite, room-framing camera, wall-top rubble and no-repeat set pieces.
- Round 8: won pair 1 (6.6 vs 6.1, lighting 8 vs 4). Narrowly lost pair 0 (6.3 vs 7.0) on empty southern floors. That led to southern cover stubs, puddles, grates, loose clusters, a player foot ring, stronger muzzle bursts, Carapax eye light, darker ambient and minimap enemy dots.
- Round 9 (first on chunk floors): lost both usable dungeon pairs, 6.5 vs 7.3 and 6.5 vs 7.4. We won lighting (8 vs 5-6) and lost on layout and composition: thick black wall masses leave dead screen area, the ambush hall floor has no designed centrepiece, and the hero and stacked enemies read poorly on dark cobble. A third pair was a bad capture (camera inside rock) and is void. Next: detail on wall tops, an inlaid dais for arenas, stronger hero rim light, crop the reference logo so the test stays blind.
