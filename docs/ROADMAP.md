# Vaelora roadmap (one item per /loop iteration, critic-gated)

Each item: implement, screenshot, blind side-by-side critic vs Emberville references, fix the top
issues, commit.

- [x] 1. Wanderer and Acolyte in-engine: PixelLab sprites (8 directions, idle and walk animations), palette-matched, in the test scene
- [x] 2. Core twin-stick controls: WASD/stick move, mouse/right-stick aim, Anima bolt fire, wing-dash with i-frames, wall collision, smooth pixel-snapped camera
- [ ] 3. Combat feel: hit flash, knockback, hit-stop, trauma screen shake, damage numbers, impact particles, muzzle flash, death bursts, light pulses
- [ ] 4. Enemy roster v1 with AI: Ashen Acolyte (ranged censer orbs), Hollow Penitent (hooded brute charge), Blight Brood (bursts into mites), plus telegraphs
- [ ] 5. Procedural Spire floors: room-graph generator, Vat Depths biome tileset (teal labs, vats, pipes), doors, room-clear lock-ins
- [x] 6. Loot: rarity tiers, drop beams, pickups, affix-rolled gear, inventory/equipment UI
- [x] 7. Progression: XP, levels, perks; 4 skills with cooldowns
- [x] 8. Boss: the Alchemist (multi-phase, arena, intro)
- [ ] 9. Hub town Vaelora: buildings, rescued Rootlings, vendors, upgrades, return portal
- [ ] 10. Biomes 2-3: Blighted Mire, Deep-Glow Caverns (plus enemy variants, tethered Vexari/Orun boss)
- [ ] 11. Audio: SFX and music
- [ ] 12. Title screen, pause/settings, save/load, run summary

## Critic log
- Round 7: our dungeon frame beat the Emberville reference in pair 0 (6.5 vs 5.5), winning on environment, props and lighting. Pair 1 was lost to the Spider Matriarch boss shot. That led to the Carapax elite, room-framing camera, wall-top rubble and no-repeat set pieces.
- Round 8: won pair 1 (6.6 vs 6.1, lighting 8 vs 4). Narrowly lost pair 0 (6.3 vs 7.0) on empty southern floors. That led to southern cover stubs, puddles, grates, loose clusters, a player foot ring, stronger muzzle bursts, Carapax eye light, darker ambient and minimap enemy dots.
