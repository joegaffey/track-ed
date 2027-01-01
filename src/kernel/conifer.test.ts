import { describe, expect, it } from "vitest";
import {
  CONIFER_CARD_HEIGHT,
  CONIFER_CARD_SCALE,
  CONIFER_CARD_WIDTH,
  CONIFER_GOLD_VARIANT,
  CONIFER_ROOT_SINK_FRACTION,
  CONIFER_SIZE,
  coniferCardPlacement,
  coniferHash,
  coniferShapeVariant,
  coniferTrunk,
  coniferVariant,
  coniferYaw,
} from "./conifer";

function yawQuaternion(yaw: number): [number, number, number, number] {
  return [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
}

describe("Klamtii conifer card placement", () => {
  it("assigns deterministic variants with about 25% gold", () => {
    const counts = [0, 0, 0, 0];
    for (let index = 0; index < 400; index += 1) {
      const id = `tree-${index}`;
      const first = coniferVariant(id);
      const second = coniferVariant(id);
      expect(first).toBe(second);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(first).toBeLessThanOrEqual(3);
      counts[first]! += 1;
    }
    expect(counts.every((count) => count > 0)).toBe(true);
    expect(counts[CONIFER_GOLD_VARIANT]! / 400).toBeGreaterThan(0.18);
    expect(counts[CONIFER_GOLD_VARIANT]! / 400).toBeLessThan(0.32);
  });

  it("maps prop scale to card dimensions like the old conifers", () => {
    const small = coniferCardPlacement({
      id: "tree-a",
      position: [1, 2, 3],
      rotation: yawQuaternion(0.4),
      scale: 0.85,
    });
    const large = coniferCardPlacement({
      id: "tree-b",
      position: [1, 2, 3],
      rotation: yawQuaternion(0.4),
      scale: 1.15,
    });

    expect(small.width).toBeCloseTo(
      CONIFER_CARD_WIDTH * CONIFER_CARD_SCALE * 0.85,
      9,
    );
    expect(small.height).toBeCloseTo(
      CONIFER_CARD_HEIGHT * CONIFER_CARD_SCALE * 0.85,
      9,
    );
    expect(large.height).toBeCloseTo(8.5 * 0.65 * 1.15, 9);
    expect(small.height).toBeGreaterThan(4.5);
    expect(large.height).toBeLessThan(7);
    expect(small.width).toBeLessThan(large.width);
    expect(small.height).toBeLessThan(large.height);
  });

  it("puts the shared card centre at the 9% root-sunk base offset", () => {
    const prop = {
      id: "tree-1",
      position: [10, 1.5, -4] as [number, number, number],
      rotation: yawQuaternion(-1.2),
      scale: 1,
    };
    const placement = coniferCardPlacement(prop);
    const expectedHeight = CONIFER_CARD_HEIGHT * CONIFER_CARD_SCALE;
    expect(placement.height).toBeCloseTo(expectedHeight, 9);
    expect(placement.center[0]).toBe(10);
    expect(placement.center[2]).toBe(-4);
    expect(placement.center[1]).toBeCloseTo(
      1.5 + expectedHeight * (0.5 - CONIFER_ROOT_SINK_FRACTION),
      9,
    );
    expect(CONIFER_ROOT_SINK_FRACTION).toBeCloseTo(0.09, 9);
  });

  it("extracts the card-0 yaw from the baked prop quaternion", () => {
    for (const yaw of [-2.9, -1.2, 0, 0.4, 2.7]) {
      expect(coniferYaw(yawQuaternion(yaw))).toBeCloseTo(yaw, 9);
    }
  });

  it("is deterministic for the same tree id and placement", () => {
    const prop = {
      id: "tree-7",
      position: [0, 0, 0] as [number, number, number],
      rotation: yawQuaternion(0.8),
      scale: 1,
    };
    const first = coniferCardPlacement(prop);
    const second = coniferCardPlacement({ ...prop });
    expect(first).toEqual(second);
    expect(coniferHash(prop.id, 0x4)).toBe(coniferHash(prop.id, 0x4));
    expect(coniferShapeVariant(prop.id)).toBe(coniferHash(prop.id, 0x4));
  });

  it("keeps the trunk separate and solid for collision", () => {
    for (const variant of [0.1, 0.5, 0.9]) {
      const trunk = coniferTrunk(variant);
      expect(trunk.height).toBeGreaterThan(0);
      expect(trunk.radius).toBeGreaterThan(0);
    }
    expect(CONIFER_SIZE).toBe(0.6);
  });
});
