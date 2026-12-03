# Six-biome terrain and parallax kit

Each biome has its own folder. All artwork is side-view and contains no character or UI. The original six flattened mockups supplied the style, palette and subjects. Generation prompts are in `prompts.json`; image generation used the built-in image tool, followed by deterministic atlas assembly and export.

## Terrain

- `terrain.png`: 1024×1024 RGBA PNG, 4×4 tiles, 256×256 per tile, zero margin and spacing. All sixteen corner combinations follow the supplied template's original order.
- `terrain-exact-mask.png`: the same painting with alpha matching the original rock/air mask pixel for pixel. Use this version when collision geometry must follow the rectangular template exactly.
- `tiles/`: sixteen individually exported tiles from `terrain.png`.
- `tileset.json`: atlas coordinates and solid/air flags in the order top-left, top-right, bottom-left, bottom-right.
- `validation.json`: edge and geometry measurements.
- `tiling-preview.png`: an assembled test map, for inspection only.

Compatible tile edges have identical RGBA pixels, including alpha. Boundary variations in `terrain.png` stay within 25.5 px of the template boundary (the allowance is 30.72 px). Full-solid tiles contain near-black interior only; empty tiles are fully transparent. There are no borders, tile grid lines or text in the assets.

Use nearest-neighbor sampling and disable mipmaps for the unpadded atlas, or use the separate tile PNGs. If your engine needs linear filtering or mipmaps, add extruded padding during import. These are corner/dual-grid tiles: choose a tile from the four adjacent solid/air corner flags; this is not a 47-tile blob autotile set.

## Background and foreground layers

The `layers/` folder contains an opaque `background-base.png`, three separate transparent PNGs (`background-far.png`, `background-mid.png`, `background-near.png`) and `foreground.png`. All five share the biome reference's original canvas dimensions. `layers.json` gives their order, registration and suggested parallax factors.

These are reconstructed painted depth planes. The originals were flattened images: hidden content is newly reconstructed, and the planes are not recoveries of original PSD layers. The composites are interpretations of the mockups, not pixel-identical source reconstructions. They are full-frame room layers, not seamless repeating background strips. Review `layers-composite-preview.png`, then tune parallax and placement in your game.

## Platforms

The `platforms/` folder contains four isolated transparent platform PNGs per biome: small plain, medium decorated, large with columns, and extra-large with a broken arch. Their painted widths are 512, 768, 1024 and 1536 px respectively, with 24 px transparent padding around each object. Full canvas dimensions vary with the platform's shape and props.

`platforms/platforms.json` records canvas size, visible width and a top-surface guide. Guides are reference positions, not finished physics colliders; author final collision in your engine.

## Review

Open `index.html` after extracting the ZIP to inspect individual layers, switch biomes, compare mask variants and review platform PNGs. `overview.png` gives a static overview. `export-validation.json` checks the actual exported PNGs rather than only the intermediate buffers. `sources/` retains the generated material, layer and platform sheets for further art edits.
