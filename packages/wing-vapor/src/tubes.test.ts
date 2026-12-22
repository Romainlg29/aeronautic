import { Vector4 } from "three";
import { describe, expect, it } from "vitest";
import { TUBE_VECTORS, type VaporTube, write_tube } from "./tubes";
import { least_edge_cos, SHAPE_STATIONS, type WingShape } from "./wing-shape";

const tube: VaporTube = {
  from: [2, 1, -3],
  to: [10, 3, -1],
  radiusM: 0.7,
  pastM: 0.4,
};

const written = (camera: { x: number; y: number; z: number }) => {
  const target = Array.from({ length: TUBE_VECTORS }, () => new Vector4());

  write_tube(tube, camera, target, 0);

  return target;
};

describe("write_tube", () => {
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
    expect([off.x, off.y, off.z].map((v) => +v.toFixed(6) + 0)).toEqual([
      0, 3, -3,
    ]);
    expect(off.w).toBeCloseTo(18 - 0.49);
  });
});

describe("least_edge_cos", () => {
  const wing = (leading_slope: number, trailing_slope: number): WingShape => {
    const spans = Float32Array.from(
      { length: SHAPE_STATIONS },
      (_, k) => (k / (SHAPE_STATIONS - 1)) * 5,
    );
    const flat = new Float32Array(SHAPE_STATIONS);

    return {
      semispanM: 5,
      rootSpanM: 0,
      leadingM: spans.map((z) => z * leading_slope),
      chordM: spans.map((z) => 20 + z * (trailing_slope - leading_slope)),
      midM: flat,
      thickness: flat,
      loading: flat,
    };
  };

  it("takes whichever edge is swept more", () => {
    expect(least_edge_cos(wing(0, 0))).toBeCloseTo(1);
    expect(least_edge_cos(wing(1, 0))).toBeCloseTo(Math.SQRT1_2);
    expect(least_edge_cos(wing(0, -1))).toBeCloseTo(Math.SQRT1_2);
  });
});
