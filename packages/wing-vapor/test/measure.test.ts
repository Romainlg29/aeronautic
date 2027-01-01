import { captureViews, measureAirframe } from "@aeronautic/core";
import { CylinderGeometry, Mesh } from "three";
import { describe, expect, it } from "vitest";
import {
  type BakedAirframe,
  deserializeCapture,
  serializeCapture,
} from "../src/bake";
import { captureAirframe, captureAirframeAsync } from "../src/measure";
import { defaultVaporAirframe } from "../src/types";
import { fighterFilter, loadFighter } from "./fixtures/fighter";

const RADIANS_PER_DEGREE = Math.PI / 180;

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
