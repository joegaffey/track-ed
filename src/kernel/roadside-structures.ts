import type { Vec3 } from "../model/baked-track";

export const ARMCO_MODULE_LENGTH = 2;
export const FENCE_MODULE_LENGTH = 3;
export const FENCE_HEIGHT = 2.4;

export interface StructureMesh {
  positions: Vec3[];
  indices: number[];
}

export interface FenceSpanGeometry {
  frame: StructureMesh;
  mesh: StructureMesh;
}

function pushOrientedTriangle(
  positions: Vec3[],
  indices: number[],
  a: Vec3,
  b: Vec3,
  c: Vec3,
  hint: Vec3,
): void {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const normal: Vec3 = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ];
  if (Math.hypot(normal[0], normal[1], normal[2]) <= 1e-9) {
    return;
  }
  const base = positions.length;
  positions.push(a, b, c);
  const dot =
    normal[0] * hint[0] + normal[1] * hint[1] + normal[2] * hint[2];
  if (dot >= 0) {
    indices.push(base, base + 1, base + 2);
  } else {
    indices.push(base, base + 2, base + 1);
  }
}

function pushOrientedQuad(
  positions: Vec3[],
  indices: number[],
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  hint: Vec3,
): void {
  pushOrientedTriangle(positions, indices, a, b, c, hint);
  pushOrientedTriangle(positions, indices, a, c, d, hint);
}

function addBox(mesh: StructureMesh, center: Vec3, size: Vec3): void {
  const [cx, cy, cz] = center;
  const hx = size[0] / 2;
  const hy = size[1] / 2;
  const hz = size[2] / 2;
  const local: Vec3[] = [
    [cx - hx, cy - hy, cz - hz],
    [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz],
    [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz],
    [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz],
    [cx - hx, cy + hy, cz + hz],
  ];
  const faces: Array<[number[], Vec3]> = [
    [[4, 5, 6, 7], [0, 0, 1]],
    [[1, 0, 3, 2], [0, 0, -1]],
    [[0, 4, 7, 3], [-1, 0, 0]],
    [[5, 1, 2, 6], [1, 0, 0]],
    [[3, 7, 6, 2], [0, 1, 0]],
    [[0, 1, 5, 4], [0, -1, 0]],
  ];
  for (const [face, hint] of faces) {
    pushOrientedQuad(
      mesh.positions,
      mesh.indices,
      local[face[0]!]!,
      local[face[1]!]!,
      local[face[2]!]!,
      local[face[3]!]!,
      hint,
    );
  }
}

function emptyMesh(): StructureMesh {
  return { positions: [], indices: [] };
}

export function buildArmcoBeamGeometry(length: number): StructureMesh {
  const beam = emptyMesh();
  const half = length / 2;
  const section: Array<[number, number]> = [
    [0, 0.36],
    [0.08, 0.43],
    [0.03, 0.55],
    [0.08, 0.67],
    [0, 0.74],
  ];
  for (let index = 0; index < section.length - 1; index += 1) {
    const [ax, ay] = section[index]!;
    const [bx, by] = section[index + 1]!;
    pushOrientedQuad(
      beam.positions,
      beam.indices,
      [ax, ay, -half],
      [bx, by, -half],
      [bx, by, half],
      [ax, ay, half],
      [1, 0, 0],
    );
    pushOrientedQuad(
      beam.positions,
      beam.indices,
      [ax - 0.015, ay, -half],
      [ax - 0.015, ay, half],
      [bx - 0.015, by, half],
      [bx - 0.015, by, -half],
      [-1, 0, 0],
    );
  }
  const [bottomX, bottomY] = section[0]!;
  const [topX, topY] = section[section.length - 1]!;
  pushOrientedQuad(
    beam.positions,
    beam.indices,
    [bottomX - 0.015, bottomY, -half],
    [bottomX, bottomY, -half],
    [bottomX, bottomY, half],
    [bottomX - 0.015, bottomY, half],
    [0, -1, 0],
  );
  pushOrientedQuad(
    beam.positions,
    beam.indices,
    [topX - 0.015, topY, -half],
    [topX - 0.015, topY, half],
    [topX, topY, half],
    [topX, topY, -half],
    [0, 1, 0],
  );
  return beam;
}

export function buildArmcoPostGeometry(): StructureMesh {
  const post = emptyMesh();
  addBox(post, [-0.1, 0.42, 0], [0.12, 0.84, 0.14]);
  return post;
}

function addMeshLine(
  mesh: StructureMesh,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  halfWidth: number,
): void {
  const du = u1 - u0;
  const dv = v1 - v0;
  const length = Math.hypot(du, dv);
  if (length <= 1e-6) {
    return;
  }
  const pu = (-dv / length) * halfWidth;
  const pv = (du / length) * halfWidth;
  const x = 0.015;
  const corners: Array<[number, number]> = [
    [u0 - pu, v0 - pv],
    [u0 + pu, v0 + pv],
    [u1 + pu, v1 + pv],
    [u1 - pu, v1 - pv],
  ];
  const a: Vec3 = [x, corners[0]![1], corners[0]![0]];
  const b: Vec3 = [x, corners[1]![1], corners[1]![0]];
  const c: Vec3 = [x, corners[2]![1], corners[2]![0]];
  const d: Vec3 = [x, corners[3]![1], corners[3]![0]];
  pushOrientedQuad(mesh.positions, mesh.indices, a, b, c, d, [1, 0, 0]);
  pushOrientedQuad(
    mesh.positions,
    mesh.indices,
    [x - 0.004, a[1], a[2]],
    [x - 0.004, b[1], b[2]],
    [x - 0.004, c[1], c[2]],
    [x - 0.004, d[1], d[2]],
    [-1, 0, 0],
  );
}

export function buildFenceSpanGeometry(length: number): FenceSpanGeometry {
  const frame = emptyMesh();
  const mesh = emptyMesh();
  const half = length / 2;
  const wireTop = FENCE_HEIGHT - 0.1;
  const wireBottom = 0.1;
  addBox(frame, [0, FENCE_HEIGHT - 0.04, 0], [0.06, 0.06, length]);
  addBox(frame, [0, 0.08, 0], [0.05, 0.05, length]);

  const spacing = 0.4;
  const minC = wireBottom - half;
  const maxC = wireTop + half;
  const first = Math.ceil(minC / spacing) * spacing;
  for (let c = first; c <= maxC + 1e-6; c += spacing) {
    const uStart = Math.max(-half, wireBottom - c);
    const uEnd = Math.min(half, wireTop - c);
    if (uEnd - uStart > 0.06) {
      addMeshLine(mesh, uStart, uStart + c, uEnd, uEnd + c, 0.014);
    }
  }
  const sumMin = wireBottom - half;
  const sumMax = wireTop + half;
  const firstSum = Math.ceil(sumMin / spacing) * spacing;
  for (let c = firstSum; c <= sumMax + 1e-6; c += spacing) {
    const uStart = Math.max(-half, c - wireTop);
    const uEnd = Math.min(half, c - wireBottom);
    if (uEnd - uStart > 0.06) {
      addMeshLine(mesh, uStart, c - uStart, uEnd, c - uEnd, 0.014);
    }
  }
  return { frame, mesh };
}

export function buildFencePostGeometry(): StructureMesh {
  const post = emptyMesh();
  addBox(post, [0, FENCE_HEIGHT / 2 + 0.05, 0], [0.09, FENCE_HEIGHT + 0.1, 0.09]);
  return post;
}
