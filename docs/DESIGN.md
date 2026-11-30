# Vaelora: design research and pillars

Title: **Vaelora** (story in LORE.md). An original 3/4 top-down pixel-art twin-stick action RPG. It aims to match the
*quality tier and mood* of games like Emberville: a dark, desaturated dungeon look with warm
light accents. It does not copy any game's assets, characters or exact look.

## What makes the reference games fun

| Game | What we take from it |
|---|---|
| **Dreadhunter** ("Doom x Hades") | You switch between ranged and melee constantly and must keep moving. Kinetic fights, then breathing room. Gear plus ability upgrades. |
| **Hades** | Short, readable telegraphs. Dash is i-frames plus a reposition. Each run offers build-defining picks (boons). Hub with persistent upgrades. Meta progression that never feels like grind. |
| **Enter the Gungeon / Nuclear Throne** | Weapon variety is the content. Bullets are readable at a glance. Screen shake, hit-stop and big muzzle flashes. Enemy bullet *patterns* are puzzles. |
| **Diablo II/IV, Path of Exile** | Loot rarity tiers with distinct colours and drop beams. Affix-rolled gear. The dopamine of a *drop*. Monster packs with elite modifiers. Bosses at the end of each biome. |
| **Children of Morta / Moonlighter** | Pixel art plus a dynamic-light glow. A hub town that grows visibly as you invest. |
| **Hyper Light Drifter** | Colour-coded clarity: the player, enemy shots and pickups never get lost against the floor. |

## Game-feel checklist (applied to every hit)
- Hit-stop of 40–80 ms on heavy hits and kills only, never on every bullet.
- Trauma-based screen shake (offset ∝ trauma²) that decays fast, with an option to reduce it.
- 1–2 frame white flash plus knockback on the enemy, a squash on death, and gibs or particles.
- Big muzzle flash, ejected casings, a light pulse from every shot, and projectile trails.
- Damage numbers (crit = larger and gold). Loot beams by rarity.
- A dash with i-frames and an afterimage trail. Input buffering. Coyote time on the dash.
- Readable enemy telegraphs: wind-up glow, ground decals for AoE.

## Structure
- **Hub town, Vaelora**: rescued survivors and Kindreds rebuild and upgrade buildings (smith, alchemist, kitchen, shrine, stash).
- **Runs**: procedurally generated dungeons built from room graphs. Each biome has 3 floors and a boss.
- **Biomes**: Vat Depths, Blighted Mire, Deep-Glow Caverns, Ironbark Wilds, Tide-Weaver Halls, Ash Dunes, High-Spire.
- **Build**: 2 weapons (ranged plus melee), 4 skills, rolled gear (6 slots), level-up perks.

## Tech choice
Browser and Three.js, with a custom pixel pipeline: native 640×360 render target, albedo and
emissive passes, banded dithered point lights, bloom, fog and integer upscale. All art is
generated at load time from code: hand-authored pixel grids plus procedural tiles.
