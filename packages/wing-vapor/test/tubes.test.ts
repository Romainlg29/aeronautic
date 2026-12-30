import { Vector4 } from "three";
import { describe, expect, it } from "vitest";
import { TUBE_VECTORS, type VaporTube, writeTube } from "../src/tubes";
import { SHAPE_STATIONS, type WingShape } from "@aeronautic/core";
import { leastEdgeCos } from "../src/leastEdgeCos";

const tube: VaporTube = {
  from: [2, 1, -3],
  to: [10, 3, -1],
  radiusMeters: 0.7,
  pastMeters: 0.4,
};

const written = (camera: { x: number; y: number; z: number }) => {
  const target = Array.from({ length: TUBE_VECTORS }, () => new Vector4());

  writeTube(tube, camera, target, 0);

  return target;
};

describe("writeTube", () => {
  it("puts a camera on the axis inside the tube", () => {
    const [axis, off, ends] = written({ x: 6, y: 2, z: -2 });

    expect(Math.hypot(axis.x, axis.y, axis.z)).toBeCloseTo(1);
    expect(axis.w).toBeCloseTo(Math.hypot(8, 2, 2) / 2);
    expect(off.w).toBeCloseTo(-0.49);
    expect(ends.x).toBeCloseTo(-0.4);
    expect(ends.y).toBeCloseTo(Math.hypot(8, 2, 2) + 0.4);
  });

  it("measures a camera off the axis from its nearest point", () => {
    const [axis, off] = written({ x: 6, y: 2 + 3, z: -2 - 3 });

    // Straight across the axis, which runs as far up as it does out
    expect(axis.w).toBeCloseTo(Math.hypot(8, 2, 2) / 2);
    expect([off.x, off.y, off.z].map((value) => +value.toFixed(6) + 0)).toEqual(
      [0, 3, -3],
    );
    expect(off.w).toBeCloseTo(18 - 0.49);
  });
});

describe("leastEdgeCos", () => {
  const wing = (leadingSlope: number, trailingSlope: number): WingShape => {
    const spans = Float32Array.from(
      { length: SHAPE_STATIONS },
      (_unused, k) => (k / (SHAPE_STATIONS - 1)) * 5,
    );
    const flat = new Float32Array(SHAPE_STATIONS);

    return {
      semispanMeters: 5,
      rootSpanMeters: 0,
      leadingMeters: spans.map((z) => z * leadingSlope),
      chordMeters: spans.map((z) => 20 + z * (trailingSlope - leadingSlope)),
      midMeters: flat,
      thickness: flat,
      loading: flat,
    };
  };

  it("takes whichever edge is swept more", () => {
    expect(leastEdgeCos(wing(0, 0))).toBeCloseTo(1);
    expect(leastEdgeCos(wing(1, 0))).toBeCloseTo(Math.SQRT1_2);
    expect(leastEdgeCos(wing(0, -1))).toBeCloseTo(Math.SQRT1_2);
  });
});
