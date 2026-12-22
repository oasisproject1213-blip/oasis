# DIGITAL WILDS · CC0 photo textures (Poly Haven)

Owner-approved (2026-12-06) real photo-scanned textures, CC0 (public domain, no attribution needed). See LICENSE-CC0.txt for every source URL.
Packed by `Downloads/oasis2911/devtools/cc0/pack.mjs` from the raw downloads in `Downloads/oasis2911/cc0-raw/`.

## Why .js files
OASIS runs from `file://`, where Chrome refuses image files as WebGL textures (cross-origin). Each texture is therefore a WebP
embedded as a data URL in a tiny script, which loads fine from `file://`:

```js
// tex/<name>.js  ->  window.DW_CC0['<name>'] = 'data:image/webp;base64,...'
```

Load on demand by inserting `<script src="../../assets/dw-cc0/tex/<name>.js">` (dynamic script tags work from file://),
then `new THREE.TextureLoader().load(DW_CC0[name])` (data URLs are same-origin). Set `wrapS/wrapT = RepeatWrapping`,
`encoding = THREE.sRGBEncoding` for *_diff, linear for *_nor, and `anisotropy` from the renderer caps (2-4 on weak GPUs).
Free the data URL afterwards (`delete DW_CC0[name]`) to save memory.

HDRIs (`sky_day_hdr`, `sky_golden_hdr`) are base64 Radiance .hdr: decode the data URL to a Uint8Array and use
`new THREE.RGBELoader().parse(buffer)` (lib/three-r128/examples/js/loaders/RGBELoader.js), then PMREMGenerator for scene.environment.

## Contents (all 1024 px unless noted)
Ground / rock (each has `_diff` + `_nor`, OpenGL normals):
`aerial_grass_rock` (grass + stones: steppe) · `dry_ground_rocks` (dry cracked ground: saltglare/ossuary) · `forest_leaves_02` (leaf litter: glasswood) ·
`snow_02` (rimefang) · `red_laterite_soil_stones` (red soil: rustbloom) · `cliff_side` (layered cliff: triplanar on slopes) · `rock_face_03` (rock face) ·
`aerial_rocks_04` (dark rubble: emberfault) · `sand_01` (saltglare) · `brown_mud_leaves_01` (mud: mirelight) · `bark_brown_02`, `pine_bark`,
`dead_tree_trunk_02` (bark: broadleaf / conifer / dead trees) · `mossy_rock`, `rock_boulder_dry` (boulders)

Vegetation cards (RGBA: alpha = leaf mask; use alphaTest ~0.4-0.5, or alpha-to-coverage when MSAA is on):
`grass_blades_diff`, `grass_blades_dry_diff` (golden), `grass_blades_nor` (512) · `fern_diff`, `fern_nor` (512) ·
`broadleaf_diff`, `broadleaf_nor` (512) · `branches_diff` · `fir_twig_diff` · `fir_bark_diff` · `shrub_diff` · `scrub_diff`

Sky: `sky_day_hdr` (partly cloudy midday) · `sky_golden_hdr` (golden hour)

Budget: ~20 MB total; load only what the current land needs, and fall back to the procedural look if a bundle is missing.
