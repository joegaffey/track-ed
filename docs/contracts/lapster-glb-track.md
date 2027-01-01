# Contract — `lapster-glb-track@5`

Status: normative for v1. `@4` added an optional visual-only racing-line node to `@3`; `@5` adds an optional `race` manifest block and moves the source manifest schema to `sim-track-glb-v2`. `@5` also adds an optional `trees` manifest array for authored conifer card placements and stops exporting 3D `prop_tree_*` tree visual nodes/materials; tree trunk collision remains in `col_prop`.

## Purpose

`lapster-glb-track@5` is the current export profile. It maps a valid `BakedTrack` to two files consumed by Lapster's asset compiler:

- `track.glb`;
- `track.json`, satisfying Lapster's `sim-track-glb-v2` manifest.

The optional `race` block is derived by the kernel from a closed spawn section. It is not authored in `track-ed/project@5`.

The optional `trees` array carries authored Klamtii conifer card placements derived from `BakedTrack.props` tree instances. Tree props no longer emit 3D tree visual geometry; their trunk collision is retained in `col_prop`.

`track.glb` is standard glTF 2.0. This profile owns the Lapster-specific manifest, `surface_*` node/material naming, surface metadata, spawn/collision rules, and bundle filenames.

The `.sima` pack is produced downstream by Lapster, not by track-ed.

The executable manifest schema is `schemas/lapster-track-manifest.schema.json`.

## Output files

```text
<export-dir>/
  track.glb
  track.json
```

`track.json` references the GLB by relative filename.

## Manifest

```json
{
  "schema": "sim-track-glb-v2",
  "kind": "track",
  "name": "Untitled Loop",
  "length": 312.4,
  "spawn": {
    "position": [0.0, 0.0, 0.0],
    "rotation_xyzw": [0.0, 0.0, 0.0, 1.0]
  },
  "race": {
    "version": 1,
    "layout": {
      "layout_id": "main",
      "closed": true,
      "direction": "forward",
      "points": [
        [0.0, 0.0, 0.0],
        [2.0, 0.0, 0.0],
        [4.0, 0.0, 0.0]
      ],
      "half_width": 5.0
    },
    "start_finish": {
      "section_id": "main",
      "fraction": 0.0,
      "position": [0.0, 0.0, 0.0],
      "rotation_xyzw": [0.0, 0.0, 0.0, 1.0]
    },
    "grid": [
      {
        "name": "grid_0",
        "position": [0.0, 0.0, 2.0],
        "rotation_xyzw": [0.0, 0.0, 0.0, 1.0]
      }
    ],
    "sectors": [
      { "name": "sector_1", "start_fraction": 0.0, "end_fraction": 0.25 },
      { "name": "sector_2", "start_fraction": 0.25, "end_fraction": 0.5 },
      { "name": "sector_3", "start_fraction": 0.5, "end_fraction": 0.75 },
      { "name": "sector_4", "start_fraction": 0.75, "end_fraction": 1.0 }
    ]
  },
  "trees": [
    {
      "position": [12.0, 0.0, -4.0],
      "yaw": 0.4,
      "width": 4.16,
      "height": 5.525,
      "variant": 1
    }
  ],
  "visual": {
    "glb": "track.glb",
    "include": ["surface_*", "prop_*", "racing_line"],
    "exclude": [],
    "scale": 1.0,
    "yaw_degrees": 0.0,
    "offset": [0.0, 0.0, 0.0]
  },
  "collision": {
    "include": ["surface_*", "col_*"],
    "exclude": []
  },
  "surfaces": [
    { "id": 0, "name": "asphalt", "friction": 1.0, "roughness": 0.02, "materials": ["asphalt"] },
    { "id": 1, "name": "dirt", "friction": 0.7, "roughness": 1.0, "materials": ["dirt"] },
    { "id": 2, "name": "grass", "friction": 0.35, "roughness": 0.8, "materials": ["grass"] },
    { "id": 3, "name": "kerb_red", "friction": 0.9, "roughness": 0.2, "materials": ["kerb_red"] },
    { "id": 4, "name": "kerb_white", "friction": 0.9, "roughness": 0.2, "materials": ["kerb_white"] },
    { "id": 5, "name": "wall", "friction": 0.45, "roughness": 0.65, "materials": ["wall"] }
  ],
  "default_surface": 0
}
```

## Mapping from `BakedTrack`

- `name` -> `name`.
- `length` -> `length`.
- first spawn -> `spawn`.
- `cameras` -> `cameras`, or omitted when empty.
- `race` -> an optional `race` block with the same `version`, `layout`, `start_finish`, `grid`, and `sectors` fields. When `race` is absent, the manifest omits the block.
- `props` tree instances -> an optional top-level `trees` array, one entry per tree prop (`position`, `yaw`, `width`, `height`, `variant`). When there are no tree props, the manifest omits `trees`. Tree props emit no `prop_tree_*` visual nodes, tree materials, or 3D tree geometry.
- `surfaces` -> `surfaces`.
- `roadUvs` -> per-vertex road-aligned UVs for the `surfaceGraph` asphalt and dirt primitives. Grass, kerb, wall, and prop geometry keeps world-planar XZ UVs; when `roadUvs` is absent, all surfaces fall back to world-planar XZ UVs.
- surface graph -> GLB visual and collision meshes without geometry changes.
- `kerbGraph` -> additional `surface_kerb_*` GLB visual and collision meshes without geometry changes. When `kerbGraph` is absent, no kerb nodes or surfaces are emitted.
- `wallGraph` -> additional `surface_wall` GLB visual and collision mesh without geometry changes. When `wallGraph` is absent, no wall node is emitted.
- `racingLine` -> an optional visual-only `racing_line` node with its own `racing_line` material and texture. It is included in `visual.include` but never in `collision.include`. When `racingLine` is absent, no racing-line node is emitted.
- `BakedTrack.props` non-tree instances -> world-space `prop_*` visual meshes grouped by prop material. Prop geometry follows Lapster's procedural prop conventions: concrete barrier blocks, alternating blue/white tyre stacks, armco beams/posts, and fence frames/mesh. Tree props emit no visual geometry. Props with `collision: true` also emit a merged `col_prop` collision mesh using the `wall` material. Tree collision uses the trunk cylinder only at the same base position, quaternion, and trunk dimensions as before; canopies are visual-only. Props never alter the surface or roadside graphs.

## Lapster GLB conventions

- Ground GLB scene nodes MUST be named `surface_asphalt`, `surface_dirt`, `surface_grass`.
- The asphalt material MUST embed the exact bytes of the deterministic 512x256 skidpad road `image/png` texture (`src/export/lapster/assets/skidpad-road.png`, SHA-256 `858a1b772f097a03afcb97df9405e522f8db94a22617f3506b7504022d3ce439`). This embedded road texture is the default asphalt base-color texture and MUST remain GLB image 0. Dirt MUST embed a deterministic 256x256 procedural tarmac `image/png` texture tinted to the surface colour. Grass MUST embed a deterministic 256x256 procedural grass texture. The racing line MUST embed a deterministic 256x256 tarmac texture with a dark core that feathers to the asphalt tint across the ribbon. Kerbs, walls, and props MUST embed deterministic solid-colour `image/png` textures. All material `baseColorFactor` values are white because tint is baked into the texture; Lapster's GLB track importer supplies white vertex colours to GLB track meshes.
- Every visual mesh primitive MUST include `TEXCOORD_0` using repeat-wrapped UVs; texture samplers use repeat wrapping. Asphalt and dirt `TEXCOORD_0` MUST be road-aligned: `U` runs across the road (`-lateral / 15`) and `V` runs along the centreline with a `~7.73 m` tile length; closed centreline loops use a whole-number tile count so the V seam is continuous. Grass, kerb, wall, and prop `TEXCOORD_0` MUST remain world-planar XZ UVs (`x / 7`, `z / 7`). The racing-line UV `V` axis spans the ribbon width from `0` to `1` so the feather is baked into the texture.
- Kerb, wall, concrete, tyre, armco, and fence-frame materials MUST set `extras.outline = true` so Lapster restores the OG editor's ink outlines. `fence_mesh` MUST set `extras.outline = false`. Tree trunk and foliage materials are not emitted. Asphalt, dirt, grass, and racing-line materials omit the flag.
- Kerb GLB scene nodes MUST be named `surface_kerb_red` and `surface_kerb_white`.
- Wall GLB scene nodes MUST be named `surface_wall`.
- The optional racing-line GLB scene node MUST be named `racing_line` and MUST use the `racing_line` material. It is visual-only and MUST NOT be included in `collision.include`.
- Prop visual GLB scene nodes MUST be named `prop_*` (`prop_tire_blue`, `prop_tire_white`, `prop_block`, `prop_armco_beam`, `prop_armco_post`, `prop_fence_frame`, `prop_fence_mesh`). Conifer tree props MUST NOT emit `prop_tree_*` nodes, tree materials, or 3D foliage/trunk visual geometry.
- Prop materials MUST use Lapster's conventional names: `tire_blue`, `tire_white`, `concrete`, `armco_beam`, `armco_post`, `fence_frame`, and `fence_mesh`.
- Prop collision GLB scene nodes MUST be named `col_*` (`col_prop`) and MUST use the `wall` material. Tree-trunk collision MUST remain in `col_prop` at the same base position, quaternion, and trunk dimensions even though tree visuals are not exported.
- Each surface node MUST use a material with the matching surface name.
- `visual.include` MUST contain `surface_*`, MUST contain `prop_*` when the track has props, and MUST contain `racing_line` when the track has a racing line.
- `visual.exclude` MUST be `[]`.
- `collision.include` MUST be `["surface_*"]` when no prop has solid collision, or `["surface_*", "col_*"]` when at least one prop does.
- `collision.exclude` MUST be `[]`.
- v1 uses the same GLB nodes for visual and collision.
- If visual detail diverges later, emit separate `col_*` nodes and include those for collision.
- `visual.scale` MUST be `1`, `yaw_degrees` MUST be `0`, and `offset` MUST be `[0, 0, 0]`.

## Surfaces

- `id` MUST be unique.
- `name` MUST be unique and non-empty.
- `default_surface` MUST reference a declared surface.
- `materials` MUST contain at least one material name.
- v1 defaults:
  - asphalt: id `0`, friction `1.0`, roughness `0.02`;
  - dirt: id `1`, friction `0.7`, roughness `1.0`;
  - grass: id `2`, friction `0.35`, roughness `0.8`;
  - kerb_red: id `3`, friction `0.9`, roughness `0.2`;
  - kerb_white: id `4`, friction `0.9`, roughness `0.2`;
  - wall: id `5`, friction `0.45`, roughness `0.65`.
- Kerb surfaces are emitted only when a kerb graph is present.
- The wall surface is emitted when a wall graph is present or when any prop has solid collision.
- The racing line is visual-only and MUST NOT be declared in `surfaces` or included in collision.
- `mountable` is omitted in `@3`; Lapster treats omitted as `false`, so all kerb and wall faces participate in collision. This matches the v1 all-kerb-faces-solid decision.

## Race

The `race` block mirrors Lapster's `RaceData` contract in `crates/sim-types/src/race.rs`; field names are identical.

- `version` MUST be `1`.
- `layout.layout_id` is the spawn centreline id.
- `layout.closed` MUST be `true` for the MVP.
- `layout.direction` is `"forward"` because route points follow centreline order.
- `layout.points` are world-space `[x, y, z]` points at roughly 2 m spacing, ordered in travel direction, with index 0 nearest the start/finish. The last point is not duplicated.
- `layout.half_width` is `project.road.halfWidth`.
- `start_finish.section_id` is the spawn centreline id. `start_finish.fraction` is the authored spawn fraction. `start_finish.position` MUST match `layout.points[0]`. `rotation_xyzw` is normalized and faces the route tangent.
- `grid` contains ten pole-first logical slots derived behind the start line. Each slot is a `name`, `position`, and `rotation_xyzw`. Slots are clamped inside `layout.half_width` and sampled on asphalt. They are race setup, not painted track geometry.
- `sectors` contains four equal `SectorSpec` entries covering `[0, 1]` exactly once, in order.
- The route, grid, and start/finish are validated before export: finite points, at least three points, a closed layout, positive half-width, a start/finish matching point 0, between 1 and 10 grid slots inside the road and on asphalt, ordered contiguous sectors covering `[0, 1]`, and route samples on asphalt.
- If the spawn centreline is open, the kernel omits `race` and records a warning. Export still succeeds.
- The race layout is independent of the visual `racing_line` node. It does not alter the welded ground graph, collision, roadside graphs, props, or the racing line.

## Trees

`trees` is an optional top-level manifest array in `sim-track-glb-v2`.

- Each entry is one tree prop: `position: [x, y, z]` is the tree base on the ground in track coordinates; `yaw` is the card-0 world yaw in radians (card 1 is `yaw + 90°`); `width` and `height` are card dimensions in metres; `variant` is the Klamtii atlas cell `0..3` (0 green A1, 1 green A2, 2 green B1, 3 gold A3).
- `variant` is deterministic from the tree prop id using four uniform buckets, so roughly 25% of trees are gold.
- `width` and `height` use `cardScale = 0.65 * prop.scale` (`prop.scale` is `0.85..1.15`, giving `0.5525..0.7475`): `width = 6.4 * cardScale`, `height = 8.5 * cardScale` (about 4.7..6.4 m tall).
- The track-ed preview renders the same two-card placement (card 0 yaw, card 1 yaw + 90°, shared centre at `base + Y * (height * 0.5 - 0.09 * height)` for the 9% root sink, alpha-test cutout, unlit atlas) so the editor matches the generated track.
- Tree run placements, spacing, jitter, yaw, and selection semantics are unchanged. Tree visuals live only in the manifest array; `track.glb` contains only their `col_prop` trunk collision.

## Spawn

- `position` is `[x, y, z]` in metres.
- `rotation_xyzw` is a normalized `xyzw` quaternion that maps track-ed's local `-Z` forward axis to the centreline tangent with `+Y` up.
- `position.y` MAY be `0`; Lapster snaps it to the collision height.
- v1 applies no axis conversion. The GLB geometry is authored in track-ed axes; glTF defines the asset front as `+Z`, and this profile does not rotate the asset to match it. Conformance MUST verify that Lapster uses the manifest spawn rotation and does not apply an additional asset-front rotation.
- If Lapster requires a different forward axis or asset orientation, the conversion MUST be declared in this profile and the profile version bumped.

## Length

- `length` is `BakedTrack.length` in metres.
- For `track-ed/project@3` it is the sum of all section lengths, including dead-ended open sections and every loop.
- For legacy `project@1`/`project@2` projects it is the main-loop arc length and branches are excluded.
- Spline sections are measured on the sampled polyline.

## Cameras

- v1 SHOULD omit `cameras`; Lapster synthesises a start camera.
- If present, camera fields are `name`, `position`, `target`, and `fov_y` in radians.

## Profile obligations

- The profile MUST be a pure mapping from `BakedTrack`.
- The profile MUST NOT repair, retriangulate, or alter geometry.
- The profile MUST reject an invalid `BakedTrack`.
- All Lapster-specific naming and defaults live in this profile.
- The profile is the only place where `.sima`, Lapster importer assumptions, and `sim-track-glb-v2` may be mentioned.

## Conformance

Run from a Lapster checkout:

```bash
cargo run -p asset-compiler -- bake-glb-track <export-dir> <out.sima>
cargo run -p asset-compiler -- inspect <out.sima>
cargo run -p asset-compiler -- validate <out.sima>
```

Then load the pack:

```text
http://127.0.0.1:8123/web/track-viewer/?track=../../<out.sima>
http://127.0.0.1:8123/web/drive/?track=../../<out.sima>
```

Acceptance: the pack validates, `inspect` reports `Track`, the track viewer shows the expected surfaces, and the car spawns and drives.

## Known importer gaps and assumptions

- Lapster's GLB track importer reads one spawn.
- It sets `pit_boxes` and `sectors` empty.
- It ignores multiple layouts and routes.
- The same GLB mesh may be used for visual and collision.
- Wildcard matching is case-insensitive; `*` and `?` are supported.
- An empty include list matches nothing.
- `length` is trusted from the manifest.
- `.sima` is produced by Lapster's compiler, not by track-ed.

## Versioning

- The profile version is `lapster-glb-track@5`.
- Changes to node names, material names, manifest fields, or surface defaults require a version bump. Texture content, UV accessors, and outline extras may evolve within `lapster-glb-track@5`.
- `@2` extends `@1` with optional kerb nodes and surfaces; ground nodes and manifest fields are unchanged.
- `@3` extends `@2` with optional wall, prop visual, and prop collision nodes. The manifest `visual.include` and `collision.include` patterns become conditional on the presence of walls/props.
- `@4` extends `@3` with an optional visual-only `racing_line` node and material. The manifest `visual.include` pattern becomes conditional on the presence of a racing line; collision selectors are unchanged.
- `@5` extends `@4` with an optional `race` manifest block and source schema `sim-track-glb-v2`, plus the optional `trees` array and removal of 3D `prop_tree_*` tree visuals/materials while keeping tree trunk collision in `col_prop`. Manifests without a closed spawn section omit `race` and remain valid; older GLBs containing `prop_tree_*` nodes remain readable.
- Lapster owns `sim-track-glb-v2`; track-ed pins a copy of the schema. `track-pack` accepts `sim-track-glb-v1`/`v2`.
