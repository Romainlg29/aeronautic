import { Flight } from "@aeronautic/core";
import { Matrix4, Object3D, type DataArrayTexture } from "three";
import { describe, expect, it } from "vitest";
import { Contrails } from "../src/Contrails";
import { puffTexel } from "../src/puffGeometry";

const render = (trails: Contrails, frame: number) => {
  const camera = new Object3D() as unknown as Parameters<
    NonNullable<typeof trails.mesh.onBeforeRender>
  >[2];

  Object.assign(camera, {
    projectionMatrix: new Matrix4().makePerspective(-1, 1, 1, -1, 1, 1000),
    matrixWorldInverse: new Matrix4(),
  });

  trails.mesh.onBeforeRender(
    { info: { frame } } as never,
    null as never,
    camera,
    null as never,
    null as never,
    null as never,
  );
};

/**
 * The puffs' texture, as the shader reads it.
 * @param trails The trails
 * @returns Its floats
 */
const texels = (trails: Contrails) =>
  (
    (trails as unknown as { _puffs: DataArrayTexture })._puffs.image
      .data as Float32Array
  ).slice();

describe("Contrails in the day's air", () => {
  it("forms and persists on the default day", () => {
    const trails = new Contrails();

    expect(trails.state.visible).toBe(true);
    expect(trails.state.persistent).toBe(true);
    expect(trails.state.efficiency).toBeGreaterThan(0.2);
    expect(trails.state.efficiency).toBeLessThan(0.4);
  });

  it("keeps its trails unloaded and pushed, the engines still pushing", () => {
    const level = new Contrails().state.fuelPerMeterKilograms;

    for (const loadFactor of [0, -1, -3]) {
      const trails = new Contrails({ flight: { loadFactor } });

      expect(trails.state.visible).toBe(true);
      expect(trails.state.fuelPerMeterKilograms).toBeGreaterThan(0.7 * level);
    }

    // The drag polar: a quarter less unloaded, the same pushed as pulled
    expect(
      new Contrails({ flight: { loadFactor: 0 } }).state.fuelPerMeterKilograms,
    ).toBeCloseTo(0.75 * level, 12);
    expect(
      new Contrails({ flight: { loadFactor: -2 } }).state.fuelPerMeterKilograms,
    ).toBeCloseTo(
      new Contrails({ flight: { loadFactor: 2 } }).state.fuelPerMeterKilograms,
      12,
    );
  });
});

describe("Contrails and what the engines burn", () => {
  it("burns no more in a hard pull than its engines make dry up there", () => {
    const level = new Contrails().state.fuelPerMeterKilograms;
    const pulled = new Contrails({ flight: { loadFactor: 9 } }).state;

    // Both engines' 70.6 kN dry, 0.36 of it at 11 km and Mach 0.85, over the
    // 21.8 kN it takes level: about 2.3 times
    expect(pulled.fuelPerMeterKilograms / level).toBeGreaterThan(2.1);
    expect(pulled.fuelPerMeterKilograms / level).toBeLessThan(2.5);

    // Without the cap the drag polar would ask for (3 + 81) / 4 = 21 times
    const unbounded = new Contrails({
      airframe: { maxThrustNewtons: Infinity, dryThrustNewtons: Infinity },
      flight: { loadFactor: 9 },
    }).state;

    expect(unbounded.fuelPerMeterKilograms / level).toBeCloseTo(21, 6);
  });

  it("burns the reheat's fuel, and lays that fuel's water", () => {
    const dry = new Contrails().state;
    const lit = new Contrails({ flight: { throttle: 1.1 } }).state;

    expect(dry.reheat).toBe(0);
    expect(lit.reheat).toBeCloseTo(1, 9);

    // Both engines' 118 kN at full reheat, 0.36 of it up here, at 1.58 times
    // the dry consumption: about six times the fuel of cruise
    expect(lit.thrustNewtons).toBeCloseTo(2 * 117_680 * 0.358, -3);
    expect(
      lit.fuelPerMeterKilograms / dry.fuelPerMeterKilograms,
    ).toBeGreaterThan(5.5);
    expect(lit.fuelPerMeterKilograms / dry.fuelPerMeterKilograms).toBeLessThan(
      6.5,
    );

    // Less of its heat pushes, so the mixing line is shallower: a colder
    // threshold, and a plume that takes longer to cool to it
    expect(lit.efficiency).toBeCloseTo(0.16, 2);
    expect(lit.criterion.thresholdKelvin).toBeLessThan(
      dry.criterion.thresholdKelvin,
    );
    expect(lit.formation.dilution).toBeGreaterThan(dry.formation.dilution);
  });

  it("lights the burner on a core already at military power", () => {
    const dry = new Contrails({ flight: { throttle: 1 } }).state;
    const just = new Contrails({ flight: { throttle: 1.001 } }).state;
    const lit = new Contrails({ flight: { throttle: 1.03 } }).state;

    // Past the detent it is lit before it is staged
    expect(just.thrustNewtons).toBeGreaterThan(dry.thrustNewtons);
    expect(lit.thrustNewtons).toBeGreaterThan(2 * 70_608 * 0.358);

    let last = 0;

    for (let throttle = 1; throttle <= 1.1; throttle += 0.005) {
      const state = new Contrails({ flight: { throttle } }).state;

      expect(state.fuelPerMeterKilograms).toBeGreaterThanOrEqual(last);
      last = state.fuelPerMeterKilograms;
    }
  });
});

describe("Contrails without the means", () => {
  it("has no burner to light on an engine without reheat", () => {
    const dry = new Contrails().state;
    const pushed = new Contrails({
      airframe: { dryThrustNewtons: 117_680 },
      flight: { throttle: 1.1 },
    }).state;

    expect(pushed.reheat).toBe(0);
    expect(pushed.fuelPerMeterKilograms).toBeCloseTo(
      dry.fuelPerMeterKilograms,
      12,
    );
  });

  it("forms nothing low down on a mild day", () => {
    const trails = new Contrails({
      air: { altitudeMeters: 3000, relativeHumidity: 0.5 },
    });

    expect(trails.state.visible).toBe(false);
  });
});

describe("Contrails that follow a flight", () => {
  it("flies the source's flight and air", () => {
    const flight = new Flight({
      airspeedMetersPerSecond: 220,
      loadFactor: 2,
      throttle: 1.1,
      altitudeMeters: 9500,
      relativeHumidity: 0.4,
    });

    const trails = new Contrails({ source: flight });

    render(trails, 1);

    expect(trails.flight.airspeedMetersPerSecond).toBe(220);
    expect(trails.flight.loadFactor).toBe(2);
    expect(trails.flight.throttle).toBe(1.1);
    expect(trails.state.reheat).toBeCloseTo(1, 9);
    expect(trails.air.altitudeMeters).toBe(9500);
    expect(trails.air.relativeHumidity).toBe(0.4);
  });

  it("rebuilds for a different number of engines", () => {
    const trails = new Contrails();
    const before = trails.mesh.geometry.index!.count;

    trails.updateAirframe({
      engines: [
        [-10, 0, 2],
        [-5, 0, 1],
        [5, 0, 1],
        [10, 0, 2],
      ],
    });

    expect(trails.mesh.geometry.index!.count).toBe(before * 2);
  });
});

describe("Contrails as they are laid", () => {
  it("lays each trail aft from its engine, and below as it ages", () => {
    const trails = new Contrails({ quality: { points: 16, puffs: 256 } });

    render(trails, 1);

    const data = texels(trails);
    const drawn = trails.mesh.geometry.drawRange.count / 6 / 2;

    expect(drawn).toBeGreaterThan(100);
    expect(drawn).toBeLessThanOrEqual(256);

    // The first engine's youngest and oldest puffs, where they were left
    const firstAt = puffTexel(0, 2, 2);
    const lastAt = puffTexel(drawn - 1, 2, 2);
    const first = data.slice(firstAt, firstAt + 3);
    const last = data.slice(lastAt, lastAt + 3);
    const age = (trails as unknown as { _written: Float32Array })._written[0];

    // The engine, at -Z forward: the canonical frame has it 7 m aft, and the
    // youngest puff its age's flight behind that
    expect(first[0]).toBeCloseTo(7 + 250 * age, 0);
    expect(last[0]).toBeGreaterThan(250 * 50);
    expect(last[1]).toBeLessThan(-50);

    // Ice along the trail, which runs back aft at the airspeed
    const ice = data[puffTexel(drawn >> 1, 0, 2) + 3];
    const middle = puffTexel(drawn >> 1, 1, 2);

    expect(ice).toBeGreaterThan(0);
    expect(data[middle]).toBeGreaterThan(0);
    expect(data[middle + 1]).toBeCloseTo(250, 3);
    expect(data[middle + 2]).toBeCloseTo(1, 1);
  });
});

describe("Contrails sent to the GPU", () => {
  it("sends only the layers with puffs in them", () => {
    // Room for 16 384 puffs a trail, and a trail that asks for far fewer
    const trails = new Contrails({ quality: "ultra" });

    render(trails, 1);

    const { _puffs: puffs } = trails as unknown as { _puffs: DataArrayTexture };
    const drawn = trails.mesh.geometry.drawRange.count / 6 / 2;

    expect(puffs.image.depth).toBe(16);
    expect(puffs.layerUpdates.size).toBe(Math.ceil(drawn / 1024));
    expect(puffs.layerUpdates.size).toBeLessThan(16);
  });

  it("sends nothing to the GPU while no trail forms", () => {
    // A warm day low down: the exhaust never reaches saturation
    const trails = new Contrails({
      air: { altitudeMeters: 0, temperatureOffsetKelvin: 15 },
    });
    const { _puffs: puffs } = trails as unknown as { _puffs: DataArrayTexture };

    render(trails, 1);

    const sent = puffs.version;

    render(trails, 2);

    expect(trails.state.visible).toBe(false);
    expect(trails.mesh.geometry.drawRange.count).toBe(0);
    expect(puffs.version).toBe(sent);

    // Up where it does, they are laid and sent again
    trails.updateAir({ altitudeMeters: 11_000, temperatureOffsetKelvin: 0 });
    render(trails, 3);

    expect(trails.mesh.geometry.drawRange.count).toBeGreaterThan(0);
    expect(puffs.version).toBeGreaterThan(sent);
  });

  it("keeps its physics through a write it does not read", () => {
    const flight = new Flight({
      altitudeMeters: 11_000,
      airspeedMetersPerSecond: 250,
    });
    const trails = new Contrails({ source: flight });

    render(trails, 1);

    const state = trails.state;

    flight.set({ roll: 1, gear: 0.5 });
    render(trails, 2);
    expect(trails.state).toBe(state);

    flight.set({ airspeedMetersPerSecond: 200 });
    render(trails, 3);
    expect(trails.state).not.toBe(state);
  });
});
