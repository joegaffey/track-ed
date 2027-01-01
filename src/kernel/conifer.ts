import type { Prop, Quat, Vec3 } from "../model/baked-track";

/**
 * Legacy 3D conifer scale retained for tree-trunk collision dimensions.
 * Collision still uses the trunk-only cylinder from `coniferTrunk`.
 */
export const CONIFER_SIZE = 0.6;

/** Klamtii card base dimensions in metres at card scale 1. */
export const CONIFER_CARD_WIDTH = 6.4;
export const CONIFER_CARD_HEIGHT = 8.5;

/**
 * Maps the authored tree prop scale (`0.85..1.15`) to card scale:
 * `cardScale = CONIFER_CARD_SCALE * prop.scale` => `0.5525..0.7475`.
 * At 8.5 m base height that is roughly 4.7..6.4 m tall (close to the old
 * layered conifers) and 3.5..4.8 m wide.
 */
export const CONIFER_CARD_SCALE = 0.65;

/** Fraction of card height sunk below the ground base to hide the root flare. */
export const CONIFER_ROOT_SINK_FRACTION = 0.09;

/** Four 512x512 cells in the baked 1024x1024 2x2 Klamtii atlas. */
export const CONIFER_VARIANT_COUNT = 4;
export const CONIFER_GOLD_VARIANT = 3;

export type ConiferVariant = 0 | 1 | 2 | 3;

/** Deterministic FNV-1a/xxhash-style hash in `[0, 1]`. */
export function coniferHash(id: string, salt: number): number {
  let hash = 0x811c9dc5 ^ salt;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d) >>> 0;
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b) >>> 0;
  hash ^= hash >>> 16;
  return (hash >>> 0) / 0xffffffff;
}

/**
 * Legacy shape variant used only for trunk collision dimensions. Preserved
 * exactly so `col_prop` tree trunks keep their previous height/radius.
 */
export function coniferShapeVariant(id: string): number {
  return coniferHash(id, 0x4);
}

export function coniferTrunk(variant: number): {
  height: number;
  radius: number;
} {
  if (variant < 0.4) {
    return { height: 2.4, radius: 0.15 };
  }
  if (variant < 0.75) {
    return { height: 2.6, radius: 0.19 };
  }
  return { height: 1.3, radius: 0.1 };
}

/**
 * Deterministic Klamtii atlas cell per tree. The four uniform buckets are
 * 0 green A1, 1 green A2, 2 green B1, 3 gold A3, so roughly 25% are gold.
 */
export function coniferVariant(id: string): ConiferVariant {
  const roll = coniferHash(id, 0x2c0);
  const variant = Math.min(
    CONIFER_VARIANT_COUNT - 1,
    Math.floor(roll * CONIFER_VARIANT_COUNT),
  );
  return variant as ConiferVariant;
}

/** Card-0 world yaw in radians from the baked yaw-only prop quaternion. */
export function coniferYaw(rotation: Quat): number {
  const [x, y, z, w] = rotation;
  return Math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + x * x));
}

export interface ConiferCardPlacement {
  variant: ConiferVariant;
  yaw: number;
  width: number;
  height: number;
  /** Shared card centre in world coordinates (base + Y*(height*0.5 - sink)). */
  center: Vec3;
}

/**
 * Shared placement contract for the editor preview and the Lapster `trees`
 * array: both card planes share the same centre, width, height, and variant;
 * card 0 uses `yaw`, card 1 uses `yaw + π/2`.
 */
export function coniferCardPlacement(
  prop: Pick<Prop, "id" | "position" | "rotation" | "scale">,
): ConiferCardPlacement {
  const cardScale = CONIFER_CARD_SCALE * prop.scale;
  const width = CONIFER_CARD_WIDTH * cardScale;
  const height = CONIFER_CARD_HEIGHT * cardScale;
  return {
    variant: coniferVariant(prop.id),
    yaw: coniferYaw(prop.rotation),
    width,
    height,
    center: [
      prop.position[0],
      prop.position[1] + height * (0.5 - CONIFER_ROOT_SINK_FRACTION),
      prop.position[2],
    ],
  };
}
