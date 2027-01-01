# Third-party notices

track-ed bundles the following runtime dependencies. Their licenses are compatible with the project's MIT/Apache-2.0 dual license.

| Package | Version | License | Source |
| --- | --- | --- | --- |
| `clipper2-ts` | 2.0.1-19 | BSL-1.0 | https://github.com/countertype/clipper2-ts |
| `earcut` | 3.2.4 | ISC | https://github.com/mapbox/earcut |
| `poly2tri` | 1.5.0 | BSD-3-Clause | https://github.com/r3mi/poly2tri.js |
| `polygon-clipping` | 0.15.7 | MIT | https://github.com/mfogel/polygon-clipping |
| `three` | 0.187.0 | MIT | https://github.com/mrdoob/three.js |

## Klamtii Tree Sprites

- Source: https://klamtii.itch.io/tree-sprites
- Author: klamtii
- License: custom permissive license (copy, modify, distribute, and derive works,
  including commercial use, without asking permission; credit appreciated but
  not required; no warranty or liability)
- Included files: `src/app/assets/conifer_klamtii/LICENSE.txt`,
  `README.txt`, `ATTRIBUTION.md`, and the preview atlas
  `conifer-atlas.png` (baked from the runtime
  `crates/sim-render/assets/conifer_klamtii/conifer_atlas_left.rgba`,
  SHA-256 `4770a27979c1e383af562fcbb45a3a55a8a147ba5bb8ac68b5179f67cdf5c9d8`)
- Used in: `src/app/scene/overlays.ts` (Klamtii conifer card preview atlas)
- Purpose: Stylized semi-realistic fir/spruce card art for conifer props.

## Lapster procedural geometry and textures

- Source: https://github.com/joegaffey/lapster
- Reference commit: `20547ab`
- License: MIT OR Apache-2.0
- Used in: `src/kernel/bake.ts`, `src/export/lapster/glb.ts`, and `src/app/scene.ts`
- Ported: concrete barrier block dimensions and material, blue/white tyre stack dimensions and materials, the legacy conifer trunk collision dimensions (3D layered foliage is no longer exported), the deterministic tarmac/grass texture generators, the curvature-biased racing-line offset/ribbon algorithm and its dark-core/asphalt-feather tint, and the distant mountain height/noise profile from `crates/sim-render/src/track_editor.rs`.

Development-only tooling (`vite`, `vitest`, `typescript`, `@types/three`) is not part of the shipped application bundle. Full license texts are available in each package under `node_modules/` after `npm install`.
