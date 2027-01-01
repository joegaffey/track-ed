import { describe, expect, it } from "vitest";
import loopFixture from "../../../fixtures/projects/loop.json";
import loopSplineFixture from "../../../fixtures/projects/loop-spline.json";
import branch30 from "../../../fixtures/projects/loop-with-branch-30.json";
import loopSpurFixture from "../../../fixtures/projects/venue-loop-spur-junction.json";
import venueFixture from "../../../fixtures/projects/venue-two-loops-spur.json";
import wallsPropsFixture from "../../../fixtures/projects/venue-walls-props.json";
import { bakeProject } from "../../kernel/bake";
import { coniferCardPlacement } from "../../kernel/conifer";
import { parseProject } from "../../kernel/project";
import {
  ROAD_V_TILE_METERS,
  TARMAC_TILE_METERS,
} from "../../kernel/constants";
import { exportLapsterGlbTrack } from "./index";

function validTrack() {
  const parsed = parseProject(loopFixture);
  return bakeProject(parsed.project!);
}

function readJsonChunk(bytes: Uint8Array): Record<string, unknown> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  expect(view.getUint32(0, true)).toBe(0x46546c67);
  expect(view.getUint32(4, true)).toBe(2);
  expect(view.getUint32(8, true)).toBe(bytes.length);
  const jsonLength = view.getUint32(12, true);
  expect(view.getUint32(16, true)).toBe(0x4e4f534a);
  const jsonBytes = bytes.slice(20, 20 + jsonLength);
  let text = "";
  for (const byte of jsonBytes) {
    text += String.fromCharCode(byte);
  }
  return JSON.parse(text.trimEnd()) as Record<string, unknown>;
}

interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
}

interface GltfBufferView {
  byteOffset?: number;
  byteLength: number;
}

interface GltfMesh {
  name: string;
  primitives: Array<{
    attributes: Record<string, number>;
    indices: number;
  }>;
}

interface GltfMaterial {
  name: string;
  pbrMetallicRoughness: {
    baseColorTexture: { index: number };
  };
}

interface GltfTexture {
  source: number;
}

interface GltfImage {
  bufferView?: number;
  mimeType: string;
}

interface GltfDocument {
  accessors: GltfAccessor[];
  bufferViews: GltfBufferView[];
  meshes: GltfMesh[];
  materials: GltfMaterial[];
  textures: GltfTexture[];
  images: GltfImage[];
}

function readGlb(bytes: Uint8Array): { gltf: GltfDocument; binary: Uint8Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  expect(view.getUint32(0, true)).toBe(0x46546c67);
  expect(view.getUint32(4, true)).toBe(2);
  const jsonLength = view.getUint32(12, true);
  const jsonStart = 20;
  const jsonText = new TextDecoder().decode(
    bytes.subarray(jsonStart, jsonStart + jsonLength),
  );
  const gltf = JSON.parse(jsonText.trimEnd()) as GltfDocument;
  const binaryHeader = jsonStart + jsonLength;
  expect(view.getUint32(binaryHeader + 4, true)).toBe(0x004e4942);
  const binaryLength = view.getUint32(binaryHeader, true);
  const binary = bytes.slice(
    binaryHeader + 8,
    binaryHeader + 8 + binaryLength,
  );
  return { gltf, binary };
}

function pngDimensions(bytes: Uint8Array): { width: number; height: number } {
  expect(Array.from(bytes.subarray(0, 8))).toEqual([
    137, 80, 78, 71, 13, 10, 26, 10,
  ]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16, false), height: view.getUint32(20, false) };
}

function readImageBytes(
  gltf: GltfDocument,
  binary: Uint8Array,
  imageIndex: number,
): Uint8Array {
  const image = gltf.images[imageIndex]!;
  expect(image.mimeType).toBe("image/png");
  expect(image.bufferView).toBeDefined();
  const bufferView = gltf.bufferViews[image.bufferView!]!;
  const offset = bufferView.byteOffset ?? 0;
  return binary.slice(offset, offset + bufferView.byteLength);
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function readAccessorValues(
  gltf: GltfDocument,
  binary: Uint8Array,
  accessorIndex: number,
): number[] {
  const accessor = gltf.accessors[accessorIndex]!;
  const bufferView = gltf.bufferViews[accessor.bufferView!]!;
  const components =
    accessor.type === "VEC3" ? 3 : accessor.type === "VEC2" ? 2 : 1;
  const byteOffset =
    (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const data = new DataView(
    binary.buffer,
    binary.byteOffset + byteOffset,
    accessor.count * components * 4,
  );
  const values: number[] = [];
  for (let index = 0; index < accessor.count * components; index += 1) {
    values.push(
      accessor.componentType === 5126
        ? data.getFloat32(index * 4, true)
        : data.getUint32(index * 4, true),
    );
  }
  return values;
}

describe("lapster-glb-track@5", () => {
  it("emits a deterministic GLB and manifest", () => {
    const track = validTrack();
    const first = exportLapsterGlbTrack(track);
    const second = exportLapsterGlbTrack(track);

    expect(first.files.map((file) => file.name)).toEqual(["track.glb", "track.json"]);
    expect(first.files.map((file) => file.mimeType)).toEqual([
      "model/gltf-binary",
      "application/json",
    ]);
    for (let i = 0; i < first.files.length; i += 1) {
      expect(Array.from(first.files[i]!.bytes)).toEqual(Array.from(second.files[i]!.bytes));
    }
  });

  it("writes a valid manifest", () => {
    const bundle = exportLapsterGlbTrack(validTrack());
    const manifest = bundle.manifest;

    expect(manifest.schema).toBe("sim-track-glb-v2");
    expect(manifest.kind).toBe("track");
    expect(manifest.name).toBe("Loop Fixture");
    expect(manifest.length).toBeCloseTo(360, 9);
    expect(manifest.visual.glb).toBe("track.glb");
    expect(manifest.visual.include).toEqual(["surface_*", "racing_line"]);
    expect(manifest.visual.exclude).toEqual([]);
    expect(manifest.visual.scale).toBe(1);
    expect(manifest.visual.yaw_degrees).toBe(0);
    expect(manifest.visual.offset).toEqual([0, 0, 0]);
    expect(manifest.collision.include).toEqual(["surface_*"]);
    expect(manifest.collision.exclude).toEqual([]);
    expect(manifest.surfaces.map((surface) => surface.name)).toEqual([
      "asphalt",
      "dirt",
      "grass",
    ]);
    expect(manifest.default_surface).toBe(0);
    expect(manifest.race).toBeDefined();
    expect(manifest.race!.version).toBe(2);
    expect(manifest.race!.layout.layout_id).toBe("main");
    expect(manifest.race!.layout.closed).toBe(true);
    expect(manifest.race!.layout.direction).toBe("forward");
    expect(manifest.race!.layout.points[0]).toEqual(
      manifest.race!.start_finish.position,
    );
    expect(manifest.race!.start_finish.section_id).toBe("main");
    expect(manifest.race!.start_finish.fraction).toBe(0);
    expect(manifest.race!.sectors).toHaveLength(4);
    expect(manifest.start_grid).toHaveLength(10);
  });

  it("carries the start grid at the top level in order", () => {
    const track = validTrack();
    const manifest = exportLapsterGlbTrack(track).manifest;

    expect(track.startGrid).toHaveLength(10);
    expect(manifest.start_grid).toHaveLength(track.startGrid!.length);
    manifest.start_grid!.forEach((slot, index) => {
      const source = track.startGrid![index]!;
      expect(slot.name).toBe(source.name);
      expect(slot.position).toEqual(source.position);
      expect(slot.rotation_xyzw).toEqual(source.rotation_xyzw);
    });
    expect((manifest.race as unknown as { grid?: unknown }).grid).toBeUndefined();
  });

  it("exports armco and mesh fence prop nodes", () => {
    const value = structuredClone(wallsPropsFixture) as unknown as {
      sections: Array<{
        roadside: Array<{
          id?: string;
          side?: string;
          offset?: number;
          runs: Array<Record<string, unknown>>;
        }>;
      }>;
    };
    value.sections[0]!.roadside.push({
      id: "loop:structures",
      side: "left",
      offset: 10,
      runs: [
        { kind: "armco", start: 0.1, length: 0.1 },
        { kind: "fence", start: 0.3, length: 0.1 },
      ],
    });
    const parsed = parseProject(value);
    expect(parsed.issues).toEqual([]);
    const bundle = exportLapsterGlbTrack(bakeProject(parsed.project!));
    const glb = bundle.files.find((file) => file.name === "track.glb")!.bytes;
    const json = readJsonChunk(glb);
    const nodeNames = (json.nodes as Array<{ name: string }>).map(
      (node) => node.name,
    );
    expect(nodeNames).toContain("prop_armco_beam");
    expect(nodeNames).toContain("prop_armco_post");
    expect(nodeNames).toContain("prop_fence_frame");
    expect(nodeNames).toContain("prop_fence_mesh");
    expect(nodeNames).toContain("col_prop");
    const materialNames = (
      json.materials as Array<{ name: string }>
    ).map((material) => material.name);
    expect(materialNames).toContain("armco_beam");
    expect(materialNames).toContain("armco_post");
    expect(materialNames).toContain("fence_frame");
    expect(materialNames).toContain("fence_mesh");
  });

  it("includes race only when the spawn section is closed", () => {
    const openValue = structuredClone(branch30) as {
      spawn: { centerline: string; fraction: number; lateral: number };
    };
    openValue.spawn.centerline = "branch-30";
    openValue.spawn.fraction = 0.5;
    openValue.spawn.lateral = 0;
    const parsed = parseProject(openValue);
    expect(parsed.issues).toEqual([]);
    const openTrack = bakeProject(parsed.project!);

    const openBundle = exportLapsterGlbTrack(openTrack);
    expect(openBundle.manifest.schema).toBe("sim-track-glb-v2");
    expect(openBundle.manifest.race).toBeUndefined();
    expect(openBundle.manifest.start_grid).toBeUndefined();
    expect(openBundle.files.map((file) => file.name)).toEqual([
      "track.glb",
      "track.json",
    ]);

    const closedBundle = exportLapsterGlbTrack(validTrack());
    expect(closedBundle.manifest.race).toBeDefined();
    expect(closedBundle.manifest.start_grid).toHaveLength(10);
    const closedManifest = JSON.parse(
      new TextDecoder().decode(closedBundle.files[1]!.bytes),
    ) as Record<string, unknown>;
    expect(closedManifest.race).toBeDefined();
    expect((closedManifest.race as { grid?: unknown }).grid).toBeUndefined();
    expect(closedManifest.start_grid).toHaveLength(10);
    const openManifest = JSON.parse(
      new TextDecoder().decode(openBundle.files[1]!.bytes),
    ) as Record<string, unknown>;
    expect(openManifest.race).toBeUndefined();
    expect(openManifest.start_grid).toBeUndefined();
  });

  it("keeps the GLB geometry and racing line unchanged when race data is present", () => {
    const track = validTrack();
    const withRace = exportLapsterGlbTrack(track);
    const withoutRace = structuredClone(track);
    delete withoutRace.race;
    delete withoutRace.warnings;
    const without = exportLapsterGlbTrack(withoutRace);

    expect(Array.from(withRace.files[0]!.bytes)).toEqual(
      Array.from(without.files[0]!.bytes),
    );
    expect(track.racingLine).toBeDefined();
    expect(withRace.manifest.race).toBeDefined();
    expect(without.manifest.race).toBeUndefined();
  });

  it("writes a GLB with the required Lapster node and material names", () => {
    const glb = exportLapsterGlbTrack(validTrack()).files[0]!.bytes;
    const gltf = readJsonChunk(glb);

    const nodes = gltf.nodes as Array<{ name: string }>;
    expect(nodes.map((node) => node.name)).toEqual([
      "surface_asphalt",
      "surface_dirt",
      "surface_grass",
      "racing_line",
    ]);

    const materials = gltf.materials as Array<{
      name: string;
      pbrMetallicRoughness: { baseColorTexture: { index: number } };
    }>;
    expect(materials.map((material) => material.name)).toEqual([
      "asphalt",
      "dirt",
      "grass",
      "racing_line",
    ]);
    expect(materials[0]!.pbrMetallicRoughness.baseColorTexture.index).toBe(0);
    expect(materials[1]!.pbrMetallicRoughness.baseColorTexture.index).toBe(1);
    expect(materials[2]!.pbrMetallicRoughness.baseColorTexture.index).toBe(2);
    expect(materials[3]!.pbrMetallicRoughness.baseColorTexture.index).toBe(3);

    const images = gltf.images as Array<{ mimeType: string }>;
    expect(images).toHaveLength(4);
    expect(images.every((image) => image.mimeType === "image/png")).toBe(true);
    const samplers = gltf.samplers as Array<{ wrapS: number; wrapT: number }>;
    expect(samplers[0]).toMatchObject({ wrapS: 10497, wrapT: 10497 });

    const meshes = gltf.meshes as Array<{
      primitives: Array<{ attributes: Record<string, number> }>;
    }>;
    const accessors = gltf.accessors as Array<{ type: string; count: number }>;
    for (const mesh of meshes) {
      const uv = mesh.primitives[0]!.attributes.TEXCOORD_0;
      expect(uv).toBeDefined();
      expect(accessors[uv!]!.type).toBe("VEC2");
      expect(accessors[uv!]!.count).toBeGreaterThan(0);
    }
  });

  it("encodes road-aligned TEXCOORD_0 (U across, V along) for asphalt and dirt while grass stays world-planar", () => {
    const parsed = parseProject(loopSplineFixture);
    expect(parsed.issues).toEqual([]);
    const track = bakeProject(parsed.project!);
    expect(track.roadUvs).toBeDefined();
    const bundle = exportLapsterGlbTrack(track);
    const { gltf, binary } = readGlb(bundle.files[0]!.bytes);

    const readSurface = (name: string) => {
      const mesh = gltf.meshes.find((candidate) => candidate.name === name);
      expect(mesh).toBeDefined();
      const primitive = mesh!.primitives[0]!;
      const uvAccessor = primitive.attributes.TEXCOORD_0!;
      return {
        uvAccessor,
        uv: readAccessorValues(gltf, binary, uvAccessor),
        indices: readAccessorValues(gltf, binary, primitive.indices),
      };
    };

    const asphalt = readSurface("surface_asphalt");
    const dirt = readSurface("surface_dirt");
    const grass = readSurface("surface_grass");
    expect(asphalt.uvAccessor).not.toBe(grass.uvAccessor);
    expect(dirt.uvAccessor).not.toBe(grass.uvAccessor);

    const tileCountV = Math.max(1, Math.round(track.length / ROAD_V_TILE_METERS));
    for (const surface of [asphalt, dirt]) {
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      for (const index of surface.indices) {
        const expected = track.roadUvs![index]!;
        expect(surface.uv[index * 2]).toBeCloseTo(expected[0], 5);
        expect(surface.uv[index * 2 + 1]).toBeCloseTo(expected[1], 5);
        minU = Math.min(minU, surface.uv[index * 2]!);
        maxU = Math.max(maxU, surface.uv[index * 2]!);
        minV = Math.min(minV, surface.uv[index * 2 + 1]!);
        maxV = Math.max(maxV, surface.uv[index * 2 + 1]!);
      }
      expect(maxU - minU).toBeLessThan(2);
      expect(minV).toBeGreaterThanOrEqual(-1e-6);
      expect(maxV).toBeLessThanOrEqual(tileCountV + 1e-3);
      expect(maxV).toBeGreaterThan(tileCountV - 1);
    }

    for (const index of grass.indices) {
      const position = track.surfaceGraph.positions[index]!;
      expect(grass.uv[index * 2]).toBeCloseTo(
        position[0] / TARMAC_TILE_METERS,
        5,
      );
      expect(grass.uv[index * 2 + 1]).toBeCloseTo(
        position[2] / TARMAC_TILE_METERS,
        5,
      );
    }

    const dirtIndices = new Set(dirt.indices);
    const sharedIndex = grass.indices.find((index) => dirtIndices.has(index));
    expect(sharedIndex).toBeDefined();
    const shared = sharedIndex!;
    expect(
      Math.abs(dirt.uv[shared * 2]! - grass.uv[shared * 2]!) +
        Math.abs(dirt.uv[shared * 2 + 1]! - grass.uv[shared * 2 + 1]!),
    ).toBeGreaterThan(1e-6);

    let differsFromWorld = 0;
    for (const index of asphalt.indices) {
      const position = track.surfaceGraph.positions[index]!;
      if (
        Math.abs(asphalt.uv[index * 2]! - position[0] / TARMAC_TILE_METERS) >
          1e-3 ||
        Math.abs(
          asphalt.uv[index * 2 + 1]! - position[2] / TARMAC_TILE_METERS,
        ) > 1e-3
      ) {
        differsFromWorld += 1;
      }
    }
    expect(differsFromWorld).toBeGreaterThan(0);
  });

  it("embeds the skidpad road texture on asphalt and keeps road-aligned UVs by default", async () => {
    const parsed = parseProject(loopSplineFixture);
    expect(parsed.issues).toEqual([]);
    const track = bakeProject(parsed.project!);
    const bundle = exportLapsterGlbTrack(track);
    const { gltf, binary } = readGlb(bundle.files[0]!.bytes);

    const asphaltMaterial = gltf.materials.find(
      (material) => material.name === "asphalt",
    )!;
    const asphaltTextureIndex =
      asphaltMaterial.pbrMetallicRoughness.baseColorTexture.index;
    const asphaltImageIndex = gltf.textures[asphaltTextureIndex]!.source;
    expect(asphaltImageIndex).toBe(0);
    const asphaltImage = readImageBytes(gltf, binary, asphaltImageIndex);
    expect(asphaltImage).toHaveLength(241839);
    expect(await sha256Hex(asphaltImage)).toBe(
      "858a1b772f097a03afcb97df9405e522f8db94a22617f3506b7504022d3ce439",
    );
    expect(pngDimensions(asphaltImage)).toEqual({ width: 512, height: 256 });

    const dirtMaterial = gltf.materials.find(
      (material) => material.name === "dirt",
    )!;
    const dirtTextureIndex =
      dirtMaterial.pbrMetallicRoughness.baseColorTexture.index;
    const dirtImageIndex = gltf.textures[dirtTextureIndex]!.source;
    expect(dirtImageIndex).not.toBe(asphaltImageIndex);
    const dirtImage = readImageBytes(gltf, binary, dirtImageIndex);
    expect(pngDimensions(dirtImage)).toEqual({ width: 256, height: 256 });
    expect(await sha256Hex(dirtImage)).not.toBe(
      "858a1b772f097a03afcb97df9405e522f8db94a22617f3506b7504022d3ce439",
    );

    const asphaltMesh = gltf.meshes.find(
      (mesh) => mesh.name === "surface_asphalt",
    )!;
    const primitive = asphaltMesh.primitives[0]!;
    const uvAccessor = primitive.attributes.TEXCOORD_0!;
    const uv = readAccessorValues(gltf, binary, uvAccessor);
    const indices = readAccessorValues(gltf, binary, primitive.indices);
    const tileCountV = Math.max(1, Math.round(track.length / ROAD_V_TILE_METERS));
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const index of indices) {
      const expected = track.roadUvs![index]!;
      expect(uv[index * 2]).toBeCloseTo(expected[0], 5);
      expect(uv[index * 2 + 1]).toBeCloseTo(expected[1], 5);
      minU = Math.min(minU, uv[index * 2]!);
      maxU = Math.max(maxU, uv[index * 2]!);
      minV = Math.min(minV, uv[index * 2 + 1]!);
      maxV = Math.max(maxV, uv[index * 2 + 1]!);
    }
    expect(minU).toBeLessThan(-0.3);
    expect(maxU).toBeGreaterThan(0.3);
    expect(minV).toBeGreaterThanOrEqual(-1e-6);
    expect(maxV).toBeLessThanOrEqual(tileCountV + 1e-3);
    expect(maxV).toBeGreaterThan(tileCountV - 1);
  });

  it("exports venue fixtures with multiple loops, dead ends, and junctions", () => {
    for (const fixture of [venueFixture, loopSpurFixture]) {
      const parsed = parseProject(fixture);
      expect(parsed.issues).toEqual([]);
      const track = bakeProject(parsed.project!);
      const bundle = exportLapsterGlbTrack(track);
      const repeat = exportLapsterGlbTrack(track);
      for (let index = 0; index < bundle.files.length; index += 1) {
        expect(Array.from(bundle.files[index]!.bytes)).toEqual(
          Array.from(repeat.files[index]!.bytes),
        );
      }

      expect(bundle.manifest.length).toBeCloseTo(track.length, 9);
      expect(bundle.manifest.length).toBeGreaterThan(0);
      expect(bundle.files.map((file) => file.name)).toEqual(["track.glb", "track.json"]);
      const glb = bundle.files[0]!.bytes;
      const gltf = readJsonChunk(glb);
      expect((gltf.nodes as Array<{ name: string }>).map((node) => node.name)).toEqual([
        "surface_asphalt",
        "surface_dirt",
        "surface_grass",
        "surface_kerb_red",
        "surface_kerb_white",
        "racing_line",
      ]);
      expect(bundle.manifest.surfaces.map((surface) => surface.name)).toEqual([
        "asphalt",
        "dirt",
        "grass",
        "kerb_red",
        "kerb_white",
      ]);
      expect(
        bundle.manifest.surfaces.filter((surface) => surface.name.startsWith("kerb_")),
      ).toHaveLength(2);
      expect(bundle.manifest.surfaces.every((surface) => !surface.mountable)).toBe(true);
    }
  });

  it("exports wall nodes, prop nodes, authored tree placements, and Wall collision", () => {
    const parsed = parseProject(wallsPropsFixture);
    expect(parsed.issues).toEqual([]);
    const track = bakeProject(parsed.project!);
    const bundle = exportLapsterGlbTrack(track);
    const gltf = readJsonChunk(bundle.files[0]!.bytes);
    const nodes = (gltf.nodes as Array<{ name: string }>).map((node) => node.name);
    expect(nodes).toContain("surface_wall");
    expect(nodes).toContain("prop_tire_blue");
    expect(nodes).toContain("prop_tire_white");
    expect(nodes).toContain("prop_block");
    expect(nodes).toContain("col_prop");
    expect(nodes.filter((name) => name.startsWith("prop_tree_"))).toEqual([]);
    const materialList = gltf.materials as Array<{
      name: string;
      extras?: { outline?: boolean };
    }>;
    const materials = materialList.map((material) => material.name);
    expect(materials).toContain("concrete");
    expect(materials).toContain("tire_blue");
    expect(materials).toContain("tire_white");
    expect(materials.filter((name) => name.startsWith("tree_"))).toEqual([]);
    for (const name of [
      "kerb_red",
      "kerb_white",
      "wall",
      "concrete",
      "tire_blue",
      "tire_white",
    ]) {
      expect(
        materialList.find((material) => material.name === name)?.extras?.outline,
      ).toBe(true);
    }
    expect(
      materialList.find((material) => material.name === "asphalt")?.extras?.outline,
    ).toBeUndefined();
    expect(bundle.manifest.visual.include).toEqual([
      "surface_*",
      "prop_*",
      "racing_line",
    ]);
    expect(bundle.manifest.collision.include).toEqual(["surface_*", "col_*"]);
    expect(bundle.manifest.surfaces.map((surface) => surface.name)).toContain("wall");
    expect(bundle.manifest.surfaces.find((surface) => surface.name === "wall")?.materials)
      .toEqual(["wall"]);

    const treeProps = track.props!.filter((prop) => prop.kind === "tree");
    expect(treeProps.length).toBeGreaterThan(0);
    expect(bundle.manifest.trees).toHaveLength(treeProps.length);
    bundle.manifest.trees!.forEach((tree, index) => {
      const prop = treeProps[index]!;
      const placement = coniferCardPlacement(prop);
      expect(tree.position).toEqual(prop.position);
      expect(tree.yaw).toBeCloseTo(placement.yaw, 9);
      expect(tree.width).toBeCloseTo(placement.width, 9);
      expect(tree.height).toBeCloseTo(placement.height, 9);
      expect(tree.variant).toBe(placement.variant);
      expect(Number.isInteger(tree.variant)).toBe(true);
      expect(tree.variant).toBeGreaterThanOrEqual(0);
      expect(tree.variant).toBeLessThanOrEqual(3);
    });

    const meshes = gltf.meshes as Array<{
      name: string;
      primitives: Array<{ indices: number }>;
    }>;
    const accessors = gltf.accessors as Array<{ count: number }>;
    const colProp = meshes.find((mesh) => mesh.name === "col_prop")!;
    const colPropTriangles =
      accessors[colProp.primitives[0]!.indices]!.count / 3;
    const expectedCollisionTriangles = track.props!
      .filter(
        (prop) =>
          prop.collision &&
          prop.kind !== "armco_post" &&
          prop.kind !== "fence_post",
      )
      .reduce(
        (total, prop) => total + (prop.kind === "tree" ? 20 : 12),
        0,
      );
    expect(colPropTriangles).toBe(expectedCollisionTriangles);
    expect(colPropTriangles).toBeGreaterThanOrEqual(
      20 * treeProps.filter((prop) => prop.collision).length,
    );
  });

  it("omits trees from legacy tracks without tree props", () => {
    const manifest = exportLapsterGlbTrack(validTrack()).manifest;
    expect(manifest.trees).toBeUndefined();
  });

  it("refuses to export an invalid track", () => {
    const track = validTrack();
    track.surfaceGraph.indices.splice(0, 3);
    track.surfaceGraph.triangleSurfaces.shift();
    expect(() => exportLapsterGlbTrack(track)).toThrow(/invalid BakedTrack/);
  });
});
