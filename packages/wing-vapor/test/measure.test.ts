import type { BakedAirframe } from "../src/measure/bake";
import { describe, expect, it } from "vitest";
import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
} from "three";
import { captureViews } from "@aeronautic/core";
import { fighterFilter, loadFighter } from "./fixtures/fighter";
import {
  captureAirframe,
  captureAirframeAsync,
  measureAirframe,
} from "../src/measure";
import { deserializeCapture, serializeCapture } from "../src/measure/bake";
import { defaultVaporAirframe } from "../src/types";
import { shapeStation } from "../src/wingShape";

const RADIANS_PER_DEGREE = Math.PI / 180;

/**
 * A closed trapezoidal wing, biconvex, in the canonical frame: x aft, y up,
 * z out along the span.
 * @returns The geometry
 */
const trapezoidWing = (planform: {
  semispan: number;
  apex: number;
  root: number;
  tip: number;
  tanSweep: number;
  thickness: number;
  height: number;
}): BufferGeometry => {
  const spans = 24;
  const chords = 16;
  const positions: number[] = [];

  const point = (eta: number, xi: number, side: number) => {
    const z = eta * planform.semispan;
    const chord =
      planform.root + (planform.tip - planform.root) * Math.abs(eta);
    const x = planform.apex + Math.abs(z) * planform.tanSweep + xi * chord;
    const y =
      planform.height + side * 2 * planform.thickness * chord * xi * (1 - xi);

    return [x, y, z];
  };

  for (const side of [1, -1]) {
    for (let i = 0; i < spans; i++) {
      for (let j = 0; j < chords; j++) {
        const e0 = -1 + (2 * i) / spans;
        const e1 = -1 + (2 * (i + 1)) / spans;
        const x0 = j / chords;
        const x1 = (j + 1) / chords;

        positions.push(
          ...point(e0, x0, side),
          ...point(e1, x0, side),
          ...point(e1, x1, side),
          ...point(e0, x0, side),
          ...point(e1, x1, side),
          ...point(e0, x1, side),
        );
      }
    }
  }

  const geometry = new BufferGeometry();

  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));

  return geometry;
};

/**
 * A closed biconvex wing of any planform, in the canonical frame.
 * @param semispan Centreline to tip
 * @param leading Where the leading edge is at one span
 * @param trailing And the trailing edge
 * @param thickness Thickness over chord
 * @returns The geometry
 */
const planformWing = (
  semispan: number,
  leading: (span: number) => number,
  trailing: (span: number) => number,
  thickness = 0.05,
): BufferGeometry => {
  const spans = 48;
  const chords = 16;
  const positions: number[] = [];

  const point = (eta: number, xi: number, side: number) => {
    const z = eta * semispan;
    const front = leading(Math.abs(z));
    const chord = trailing(Math.abs(z)) - front;

    return [
      front + xi * chord,
      side * 2 * thickness * chord * xi * (1 - xi),
      z,
    ];
  };

  for (const side of [1, -1]) {
    for (let i = 0; i < spans; i++) {
      for (let j = 0; j < chords; j++) {
        const e0 = -1 + (2 * i) / spans;
        const e1 = -1 + (2 * (i + 1)) / spans;
        const x0 = j / chords;
        const x1 = (j + 1) / chords;

        positions.push(
          ...point(e0, x0, side),
          ...point(e1, x0, side),
          ...point(e1, x1, side),
          ...point(e0, x0, side),
          ...point(e1, x1, side),
          ...point(e0, x1, side),
        );
      }
    }
  }

  const geometry = new BufferGeometry();

  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));

  return geometry;
};

/**
 * A round body along x.
 * @param nose Where its nose is
 * @param length How long
 * @param radius How fat
 * @returns The mesh
 */
const roundBody = (nose: number, length: number, radius: number): Mesh => {
  const body = new Mesh(new CylinderGeometry(radius, radius, length, 32));

  body.rotation.z = Math.PI / 2;
  body.position.set(nose + length / 2, 0, 0);

  return body;
};

describe("measureAirframe, a plain wing", () => {
  it("recovers a trapezoidal wing and its body", () => {
    const planform = {
      semispan: 6,
      apex: -4,
      root: 8,
      tip: 2,
      tanSweep: Math.tan(50 * RADIANS_PER_DEGREE),
      thickness: 0.06,
      height: 0.1,
    };

    // A body 16 m long and 1.2 m round, along x
    const body = new Mesh(new CylinderGeometry(1.2, 1.2, 16, 32));

    body.rotation.z = Math.PI / 2;
    body.position.set(-1, 0, 0);

    const model = new Group().add(new Mesh(trapezoidWing(planform)), body);

    const { airframe, shape } = measureAirframe(
      captureViews(model, { forward: [-1, 0, 0] }),
    );

    expect(airframe.spanMeters).toBeCloseTo(12, 0);
    expect(airframe.leadingEdgeSweepRadians / RADIANS_PER_DEGREE).toBeCloseTo(
      50,
      -0.5,
    );
    expect(
      Math.abs(airframe.leadingEdgeSweepRadians / RADIANS_PER_DEGREE - 50),
    ).toBeLessThan(2);
    expect(Math.abs(airframe.apexMeters - planform.apex)).toBeLessThan(0.3);
    expect(Math.abs(airframe.rootChordMeters - planform.root)).toBeLessThan(
      0.4,
    );
    expect(Math.abs(airframe.tipChordMeters - planform.tip)).toBeLessThan(0.4);
    expect(Math.abs(airframe.thickness - planform.thickness)).toBeLessThan(
      0.015,
    );
    expect(Math.abs(airframe.wingHeightMeters - planform.height)).toBeLessThan(
      0.1,
    );

    // The body: where the wing leaves it, its nose, length and radius
    expect(airframe.rootSpanMeters).toBeGreaterThan(1);
    expect(airframe.rootSpanMeters).toBeLessThan(1.8);
    expect(Math.abs(airframe.noseMeters - 9)).toBeLessThan(0.3);
    expect(Math.abs(airframe.fuselageLengthMeters - 16)).toBeLessThan(0.5);
    expect(Math.abs(airframe.fuselageRadiusMeters - 1.2)).toBeLessThan(0.25);

    // The table holds the wing as it is, the body's stations the theoretical
    // wing through it
    expect(Math.abs(shape.chordMeters[0] - planform.root)).toBeLessThan(0.4);
  });
});

describe("measureAirframe, a second surface", () => {
  it("keeps the wing and leaves out a tailplane at the same stations", () => {
    // A straight tapered wing, and a tailplane 6 m behind it out to 2.5 m
    const model = new Group().add(
      new Mesh(
        planformWing(
          6,
          (span) => -1 + span * 0.1,
          (span) => 2 - span * 0.15,
        ),
      ),
      new Mesh(
        planformWing(
          2.5,
          (span) => 5 + span * 0.3,
          () => 6.5,
        ),
      ),
      roundBody(-6, 13, 0.7),
    );

    const { shape } = measureAirframe(
      captureViews(model, { forward: [-1, 0, 0] }),
    );

    // At 2 m out the tailplane is there too, and the chord is still the wing's
    const at = shapeStation(shape, 2);

    expect(Math.abs(at.leadingMeters - -0.8)).toBeLessThan(0.25);
    expect(Math.abs(at.chordMeters - 2.5)).toBeLessThan(0.3);

    // And the tailplane is measured as one: behind, 2.5 m out, its tip's
    // leading edge 5.75 m aft
    const tail = shape.secondary;

    expect(tail?.kind).toBe("tail");
    expect(Math.abs((tail?.semispanMeters ?? 0) - 2.5)).toBeLessThan(0.25);
    expect(Math.abs((tail?.tipLeadingMeters ?? 0) - 5.75)).toBeLessThan(0.3);
  });

  it("tells a canard from a tailplane", () => {
    // A delta, and a canard 4 m ahead of its root out to 2 m
    const model = new Group().add(
      new Mesh(
        planformWing(
          5,
          (span) => -3 + span * 1.2,
          () => 4,
        ),
      ),
      new Mesh(
        planformWing(
          2,
          (span) => -7 + span * 0.8,
          (span) => -5.5 + span * 0.3,
        ),
      ),
      roundBody(-10, 15, 0.7),
    );

    const { shape } = measureAirframe(
      captureViews(model, { forward: [-1, 0, 0] }),
    );

    expect(shape.secondary?.kind).toBe("canard");
    expect(Math.abs((shape.secondary?.semispanMeters ?? 0) - 2)).toBeLessThan(
      0.25,
    );
  });
});

describe("measureAirframe, a canard and a tail", () => {
  it("takes the canard of an aircraft with a longer tail too", () => {
    const model = new Group().add(
      new Mesh(
        planformWing(
          5,
          (span) => -3 + span * 1.2,
          () => 4,
        ),
      ),
      new Mesh(
        planformWing(
          2,
          (span) => -7 + span * 0.8,
          (span) => -5.5 + span * 0.3,
        ),
      ),
      new Mesh(
        planformWing(
          3,
          (span) => 5 + span * 0.4,
          () => 7.5,
        ),
      ),
      roundBody(-10, 18, 0.7),
    );

    const { shape } = measureAirframe(
      captureViews(model, { forward: [-1, 0, 0] }),
    );

    expect(shape.secondary?.kind).toBe("canard");
    expect(Math.abs((shape.secondary?.semispanMeters ?? 0) - 2)).toBeLessThan(
      0.25,
    );
  });
});

describe("measureAirframe, wings that are not plain", () => {
  it("follows a cranked leading edge station by station", () => {
    // A double delta: 70 degrees to 2.5 m out, 45 beyond
    const inner = Math.tan(70 * RADIANS_PER_DEGREE);
    const outer = Math.tan(45 * RADIANS_PER_DEGREE);
    const crank = 2.5;

    const leading = (span: number) =>
      span < crank
        ? -8 + span * inner
        : -8 + crank * inner + (span - crank) * outer;

    const model = new Group().add(
      new Mesh(planformWing(6, leading, () => 4)),
      roundBody(-10, 15, 0.8),
    );

    const { shape } = measureAirframe(
      captureViews(model, { forward: [-1, 0, 0] }),
    );

    const slope = (from: number, to: number) =>
      (shapeStation(shape, to).leadingMeters -
        shapeStation(shape, from).leadingMeters) /
      (to - from);

    expect(Math.atan(slope(1.2, 2.2)) / RADIANS_PER_DEGREE).toBeGreaterThan(64);
    expect(Math.atan(slope(3.5, 5.5)) / RADIANS_PER_DEGREE).toBeLessThan(50);
  });

  it("cuts an engine's nacelle off the wing it hangs from", () => {
    // A straight wing, 2.4 m chord, a nacelle at 4 m out jutting 2.5 m
    // ahead of it and 1 m behind
    const wing = new Mesh(
      planformWing(
        12,
        () => 0,
        () => 2.4,
        0.14,
      ),
    );
    const model = new Group().add(wing, roundBody(-6, 18, 1));

    for (const side of [1, -1]) {
      const nacelle = roundBody(-2.5, 5.9, 0.6);

      nacelle.position.z = side * 4;
      model.add(nacelle);
    }

    const { airframe, shape } = measureAirframe(
      captureViews(model, { forward: [-1, 0, 0] }),
    );

    for (const span of [3.5, 4, 4.5]) {
      const station = shapeStation(shape, span);

      expect(Math.abs(station.leadingMeters)).toBeLessThan(0.3);
      expect(
        Math.abs(station.leadingMeters + station.chordMeters - 2.4),
      ).toBeLessThan(0.3);
    }

    expect(Math.abs(airframe.rootChordMeters - 2.4)).toBeLessThan(0.3);
    expect(airframe.rootSpanMeters).toBeLessThan(1.8);
  });
});

describe("measureAirframe, the docs' fighter", () => {
  it("measures the docs' fighter as it was measured by hand", async () => {
    const fighter = await loadFighter();
    const { airframe, shape } = measureAirframe(
      captureViews(fighter, { filter: fighterFilter }),
    );
    const byHand = defaultVaporAirframe();

    expect(Math.abs(airframe.spanMeters - byHand.spanMeters)).toBeLessThan(0.3);
    expect(
      Math.abs(
        airframe.leadingEdgeSweepRadians - byHand.leadingEdgeSweepRadians,
      ) / RADIANS_PER_DEGREE,
    ).toBeLessThan(2);
    expect(Math.abs(airframe.apexMeters - byHand.apexMeters)).toBeLessThan(0.3);
    expect(
      Math.abs(airframe.rootChordMeters - byHand.rootChordMeters),
    ).toBeLessThan(0.6);
    expect(
      Math.abs(airframe.tipChordMeters - byHand.tipChordMeters),
    ).toBeLessThan(0.3);
    // By hand, where the wing's own meshes start; captured, where the chine
    // running forward along the body stops behaving as the wing's leading
    // edge, which the air sees as a strake
    expect(airframe.rootSpanMeters).toBeGreaterThan(1);
    expect(airframe.rootSpanMeters).toBeLessThan(2.6);
    expect(Math.abs(airframe.noseMeters - byHand.noseMeters)).toBeLessThan(0.3);

    // A tailless delta: nothing ahead of or behind its wing lifts
    expect(shape.secondary ?? null).toBeNull();
  }, 30_000);

  it("measures the same off the main thread, in slices", async () => {
    const fighter = await loadFighter();
    const options = { filter: fighterFilter, resolution: 64 };
    const sync = captureAirframe(fighter, options);

    let slices = 0;
    const counting = setInterval(() => slices++, 0);
    const sliced = await captureAirframeAsync(fighter, {
      ...options,
      budgetMilliseconds: 1,
    });

    clearInterval(counting);

    expect(sliced.airframe).toEqual(sync.airframe);
    expect(sliced.shape.chordMeters).toEqual(sync.shape.chordMeters);
    // It did hand the thread back between slices
    expect(slices).toBeGreaterThan(0);
  }, 30_000);

  it("gives up when aborted", async () => {
    const fighter = await loadFighter();
    const abort = new AbortController();

    abort.abort();

    await expect(
      captureAirframeAsync(fighter, { signal: abort.signal }),
    ).rejects.toThrow(/abort/i);
  }, 30_000);
});

describe("serializeCapture", () => {
  it("bakes to JSON and reads back what was measured", async () => {
    const fighter = await loadFighter();
    const measured = captureAirframe(fighter, { filter: fighterFilter });
    const baked = JSON.parse(
      JSON.stringify(serializeCapture(measured), null, 1),
    ) as BakedAirframe;
    const read = deserializeCapture(baked);

    expect(read.airframe).toEqual(measured.airframe);
    expect(read.shape.semispanMeters).toBe(measured.shape.semispanMeters);

    for (const key of [
      "leadingMeters",
      "chordMeters",
      "midMeters",
      "thickness",
      "loading",
    ] as const) {
      read.shape[key].forEach((value, station) =>
        expect(value).toBeCloseTo(measured.shape[key][station], 2),
      );
    }

    expect(read.shape.secondary ?? null).toEqual(
      measured.shape.secondary ?? null,
    );
  }, 30_000);

  it("refuses a bake of another version", () => {
    const measured = measureAirframe(
      captureViews(new Mesh(new CylinderGeometry(1, 1, 4)), {}),
    );
    const baked = serializeCapture(measured);

    expect(() => deserializeCapture({ ...baked, version: 0 })).toThrow(
      /version/,
    );
  });
});
