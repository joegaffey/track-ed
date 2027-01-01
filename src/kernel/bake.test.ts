import { describe, expect, it } from "vitest";
import loopFixture from "../../fixtures/projects/loop.json";
import loopSplineFixture from "../../fixtures/projects/loop-spline.json";
import branch30 from "../../fixtures/projects/loop-with-branch-30.json";
import { bakeProject } from "./bake";
import { parseProject } from "./project";
import {
  ROAD_U_TILE_METERS,
  ROAD_V_TILE_METERS,
  TARMAC_TILE_METERS,
} from "./constants";
import { centerlineLength, simplifyPolyline } from "./geometry";
import { sampleCenterline } from "./spline";
import type { Vec2 } from "./geometry";
import { validateBakedTrack } from "./validate-baked";
import type { BakedTrack, Vec3 } from "../model/baked-track";

function triangleArea(a: Vec3, b: Vec3, c: Vec3): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const acx = c[0] - a[0];
  const acy = c[1] - a[1];
  const acz = c[2] - a[2];
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  return Math.hypot(nx, ny, nz) / 2;
}

function surfaceAreas(track: BakedTrack): Map<number, number> {
  const areas = new Map<number, number>();
  const graph = track.surfaceGraph;
  const triangleCount = graph.indices.length / 3;
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const a = graph.positions[graph.indices[triangle * 3]!]!;
    const b = graph.positions[graph.indices[triangle * 3 + 1]!]!;
    const c = graph.positions[graph.indices[triangle * 3 + 2]!]!;
    const surfaceId = graph.triangleSurfaces[triangle]!;
    areas.set(surfaceId, (areas.get(surfaceId) ?? 0) + triangleArea(a, b, c));
  }
  return areas;
}

function loadLoopProject() {
  const parsed = parseProject(loopFixture);
  expect(parsed.issues).toEqual([]);
  expect(parsed.project).not.toBeNull();
  return parsed.project!;
}

function roadVertexIndices(track: BakedTrack): number[] {
  const indices = new Set<number>();
  const graph = track.surfaceGraph;
  for (let triangle = 0; triangle < graph.triangleSurfaces.length; triangle += 1) {
    const surfaceId = graph.triangleSurfaces[triangle]!;
    if (surfaceId !== 0 && surfaceId !== 1) {
      continue;
    }
    for (let corner = 0; corner < 3; corner += 1) {
      indices.add(graph.indices[triangle * 3 + corner]!);
    }
  }
  return [...indices].sort((a, b) => a - b);
}

function nearestCenterlineProjection(
  points: readonly Vec2[],
  closed: boolean,
  point: Vec2,
): { along: number; lateral: number; segment: number } {
  const count = closed ? points.length : points.length - 1;
  let alongStart = 0;
  let bestDistanceSq = Infinity;
  let result = { along: 0, lateral: 0, segment: 0 };
  for (let index = 0; index < count; index += 1) {
    const a = points[index]!;
    const b = points[(index + 1) % points.length]!;
    const abx = b[0] - a[0];
    const abz = b[1] - a[1];
    const lengthSq = abx * abx + abz * abz;
    if (lengthSq <= 1e-18) {
      continue;
    }
    const length = Math.sqrt(lengthSq);
    const apx = point[0] - a[0];
    const apz = point[1] - a[1];
    const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / lengthSq));
    const closestX = a[0] + abx * t;
    const closestZ = a[1] + abz * t;
    const dx = point[0] - closestX;
    const dz = point[1] - closestZ;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq < bestDistanceSq) {
      bestDistanceSq = distanceSq;
      const dirX = abx / length;
      const dirZ = abz / length;
      const lateral = dirX * (point[1] - a[1]) - dirZ * (point[0] - a[0]);
      result = {
        along: alongStart + t * length,
        lateral,
        segment: index,
      };
    }
    alongStart += length;
  }
  return result;
}

function loadLoopSplineProject() {
  const parsed = parseProject(loopSplineFixture);
  expect(parsed.issues).toEqual([]);
  expect(parsed.project).not.toBeNull();
  return parsed.project!;
}

type Quat4 = [number, number, number, number];

function multiplyQuat(a: Quat4, b: Quat4): Quat4 {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function rotateVector(q: Quat4, v: Vec3): Vec3 {
  const [x, y, z, w] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

describe("bakeProject", () => {
  it("bakes one welded surface graph with asphalt, dirt, and grass", () => {
    const track = bakeProject(loadLoopProject());

    expect(track.kind).toBe("track");
    expect(track.name).toBe("Loop Fixture");
    expect(track.length).toBeCloseTo(360, 9);
    expect(track.surfaces.map((surface) => surface.name)).toEqual([
      "asphalt",
      "dirt",
      "grass",
    ]);
    expect(track.surfaceGraph.positions.length).toBeGreaterThan(0);
    expect(track.surfaceGraph.indices.length).toBeGreaterThan(0);
    expect(track.surfaceGraph.triangleSurfaces).toHaveLength(
      track.surfaceGraph.indices.length / 3,
    );
  });

  it("produces a valid watertight loop with only perimeter boundary edges", () => {
    const track = bakeProject(loadLoopProject());
    const validation = validateBakedTrack(track);

    expect(validation.violations.filter((violation) => violation.severity === "error")).toEqual(
      [],
    );
    expect(validation.ok).toBe(true);
    expect(validation.topology.interiorBoundaryEdges).toHaveLength(0);
    expect(validation.topology.nonManifoldEdges).toHaveLength(0);
    expect(validation.topology.tJunctions).toHaveLength(0);
    expect(validation.topology.degenerateTriangles).toHaveLength(0);
    expect(validation.topology.badWindingTriangles).toHaveLength(0);
    expect(validation.topology.overlapPairs).toHaveLength(0);
    expect(validation.topology.duplicateTriangles).toHaveLength(0);
    expect(validation.topology.outerBoundaryEdges).toHaveLength(4);
  });

  it("covers the whole scene rectangle exactly once", () => {
    const track = bakeProject(loadLoopProject());
    const areas = surfaceAreas(track);
    const bounds = track.bounds;
    const sceneArea =
      (bounds.max[0] - bounds.min[0]) * (bounds.max[2] - bounds.min[2]);

    expect(areas.get(0)).toBeCloseTo(3600, 6);
    expect(areas.get(1)).toBeCloseTo(2160, 6);
    expect(areas.get(2)).toBeCloseTo(22240, 6);
    expect([...areas.values()].reduce((sum, area) => sum + area, 0)).toBeCloseTo(
      sceneArea,
      6,
    );
  });

  it("creates a normalized spawn at the centreline start", () => {
    const track = bakeProject(loadLoopProject());
    const spawn = track.spawns[0]!;
    const [x, y, z, w] = spawn.rotation;
    expect(spawn.position).toEqual([0, 0, 0]);
    expect(Math.hypot(x, y, z, w)).toBeCloseTo(1, 12);
  });


  it("pre-flips the spawn rotation so the runtime drive flip follows the route tangent", () => {
    const track = bakeProject(loadLoopProject());
    const spawn = track.spawns[0]!;
    const race = track.race!;
    const start = race.layout.points[0]!;
    const next = race.layout.points[1]!;
    const tangentLength = Math.hypot(next[0] - start[0], next[2] - start[2]);
    const tangentX = (next[0] - start[0]) / tangentLength;
    const tangentZ = (next[2] - start[2]) / tangentLength;

    // Lapster applies this flip to the metadata spawn rotation at runtime.
    const driveFlip: Quat4 = [0, 1, 0, 0];
    const runtimeRotation = multiplyQuat(driveFlip, spawn.rotation);
    const forward = rotateVector(runtimeRotation, [0, 0, -1]);

    expect(forward[1]).toBeCloseTo(0, 6);
    expect(forward[0]).toBeCloseTo(tangentX, 6);
    expect(forward[2]).toBeCloseTo(tangentZ, 6);
    expect(forward[0] * tangentX + forward[2] * tangentZ).toBeGreaterThan(0.999);
  });

  it("samples the spawn at the requested fraction and lateral offset", () => {
    const value = structuredClone(loopFixture) as {
      spawn: { centerline: string; fraction: number; lateral: number };
    };
    value.spawn.fraction = 0.5;
    value.spawn.lateral = 2;

    const parsed = parseProject(value);
    expect(parsed.issues).toEqual([]);
    const track = bakeProject(parsed.project!);
    const spawn = track.spawns[0]!;

    expect(spawn.position[0]).toBeCloseTo(81.6, 9);
    expect(spawn.position[2]).toBeCloseTo(81.2, 9);
    const [x, y, z, w] = spawn.rotation;
    expect(Math.hypot(x, y, z, w)).toBeCloseTo(1, 12);
  });

  it("supports a spawn on an attached branch", () => {
    const value = structuredClone(branch30) as {
      spawn: { centerline: string; fraction: number; lateral: number };
    };
    value.spawn.centerline = "branch-30";
    value.spawn.fraction = 0.5;
    value.spawn.lateral = 0;

    const parsed = parseProject(value);
    expect(parsed.issues).toEqual([]);
    const track = bakeProject(parsed.project!);
    expect(validateBakedTrack(track).ok).toBe(true);
    expect(track.spawns).toHaveLength(1);
  });

  it("tolerates a collinear control point inserted on a straight segment", () => {
    const value = structuredClone(loopFixture) as {
      centerlines: Array<{ points: number[][] }>;
    };
    value.centerlines[0]!.points.splice(1, 0, [40, 0]);
    const parsed = parseProject(value);
    expect(parsed.issues).toEqual([]);
    const track = bakeProject(parsed.project!);
    expect(validateBakedTrack(track).ok).toBe(true);
    const area = [...surfaceAreas(track).values()].reduce((sum, value) => sum + value, 0);
    expect(area).toBeCloseTo(
      (track.bounds.max[0] - track.bounds.min[0]) *
        (track.bounds.max[2] - track.bounds.min[2]),
      5,
    );
  });

  it("bakes finite road-aligned UVs for asphalt and dirt vertices", () => {
    const track = bakeProject(loadLoopProject());
    const roadIndices = roadVertexIndices(track);

    expect(track.roadUvs).toBeDefined();
    expect(track.roadUvs).toHaveLength(track.surfaceGraph.positions.length);
    expect(roadIndices.length).toBeGreaterThan(0);
    const graph = track.surfaceGraph;
    let asphaltVertices = 0;
    let dirtVertices = 0;
    for (let triangle = 0; triangle < graph.triangleSurfaces.length; triangle += 1) {
      const surfaceId = graph.triangleSurfaces[triangle]!;
      if (surfaceId === 0) {
        asphaltVertices += 1;
      } else if (surfaceId === 1) {
        dirtVertices += 1;
      }
    }
    expect(asphaltVertices).toBeGreaterThan(0);
    expect(dirtVertices).toBeGreaterThan(0);
    for (const index of roadIndices) {
      const uv = track.roadUvs![index]!;
      expect(Number.isFinite(uv[0])).toBe(true);
      expect(Number.isFinite(uv[1])).toBe(true);
    }
  });

  it("maps road UVs across the road (U) and along the centreline (V)", () => {
    const project = loadLoopSplineProject();
    const track = bakeProject(project);
    const roadIndices = roadVertexIndices(track);
    const section = project.centerlines[0]!;
    const points = simplifyPolyline(
      sampleCenterline(section.points as Vec2[], true, section.spline),
      true,
    );
    const total = centerlineLength(points, true);
    const tileCountV = Math.max(1, Math.round(total / ROAD_V_TILE_METERS));
    let minU = Infinity;
    let maxU = -Infinity;
    let differsFromWorld = 0;
    const firstSegment: Array<{ along: number; v: number }> = [];

    for (const index of roadIndices) {
      const position = track.surfaceGraph.positions[index]!;
      const uv = track.roadUvs![index]!;
      const projection = nearestCenterlineProjection(points, true, [
        position[0],
        position[2],
      ]);
      expect(uv[0]).toBeCloseTo(-projection.lateral / ROAD_U_TILE_METERS, 5);
      expect(uv[1]).toBeCloseTo((projection.along * tileCountV) / total, 5);
      minU = Math.min(minU, uv[0]);
      maxU = Math.max(maxU, uv[0]);
      const worldU = position[0] / TARMAC_TILE_METERS;
      const worldV = position[2] / TARMAC_TILE_METERS;
      if (
        Math.abs(uv[0] - worldU) > 1e-3 ||
        Math.abs(uv[1] - worldV) > 1e-3
      ) {
        differsFromWorld += 1;
      }
      if (projection.segment === 0 && projection.along > 0 && projection.along < total * 0.4) {
        firstSegment.push({ along: projection.along, v: uv[1] });
      }
    }

    expect(minU).toBeLessThan(-0.5);
    expect(maxU).toBeGreaterThan(0.5);
    expect(differsFromWorld).toBeGreaterThan(0);
    expect(firstSegment.length).toBeGreaterThan(1);
    firstSegment.sort((a, b) => a.along - b.along);
    for (let index = 1; index < firstSegment.length; index += 1) {
      if (firstSegment[index]!.along > firstSegment[index - 1]!.along + 1e-6) {
        expect(firstSegment[index]!.v).toBeGreaterThan(firstSegment[index - 1]!.v);
      }
    }
  });

  it("uses a whole-number V tile count so a closed loop seam is continuous", () => {
    const project = loadLoopSplineProject();
    const track = bakeProject(project);
    const roadIndices = roadVertexIndices(track);
    const section = project.centerlines[0]!;
    const points = simplifyPolyline(
      sampleCenterline(section.points as Vec2[], true, section.spline),
      true,
    );
    const total = centerlineLength(points, true);
    const tileCountV = Math.max(1, Math.round(total / ROAD_V_TILE_METERS));
    const vValues = roadIndices.map((index) => track.roadUvs![index]![1]);
    const maxV = Math.max(...vValues);
    const minV = Math.min(...vValues);

    expect(tileCountV).toBeGreaterThan(1);
    expect(minV).toBeGreaterThanOrEqual(-1e-9);
    expect(maxV).toBeLessThanOrEqual(tileCountV + 1e-6);
    expect(maxV).toBeGreaterThan(tileCountV - 1);
    expect(tileCountV - maxV).toBeGreaterThanOrEqual(0);
    expect(tileCountV - maxV).toBeLessThan(1);
  });

  it("is deterministic", () => {
    const project = loadLoopProject();
    expect(bakeProject(project)).toEqual(bakeProject(project));
  });
});
