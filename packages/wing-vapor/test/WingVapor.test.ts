import { Flight } from "@aeronautic/core";
import { Matrix4, Object3D } from "three";
import { describe, expect, it } from "vitest";
import { WingVapor } from "../src/WingVapor";
import type { WingVaporSettings } from "../src/wingVaporOptions";

const render = (vapor: WingVapor, frame: number) => {
  const camera = new Object3D() as unknown as Parameters<
    NonNullable<typeof vapor.mesh.onBeforeRender>
  >[2];

  Object.assign(camera, {
    projectionMatrix: new Matrix4().makePerspective(-1, 1, 1, -1, 1, 1000),
    matrixWorldInverse: new Matrix4(),
  });

  vapor.mesh.onBeforeRender(
    { info: { frame } } as never,
    null as never,
    camera,
    null as never,
    null as never,
    null as never,
  );
};

/** The field of a vapour given its flight as settings */
const flown = (settings: WingVaporSettings) => {
  const vapor = new WingVapor(settings);

  render(vapor, 1);

  return vapor.state.field;
};

describe("WingVapor with a flight", () => {
  it("flies the flight's flight and air", () => {
    const flight = new Flight({
      airspeedMetersPerSecond: 120,
      angleOfAttackRadians: 0.1,
      altitudeMeters: 1234,
      relativeHumidity: 0.9,
    });

    const vapor = new WingVapor({ flight });

    render(vapor, 1);

    // To the nearest ten metres, so the table is not rebuilt every frame
    expect(vapor.state.field).toEqual(
      flown({
        airspeedMetersPerSecond: 120,
        angleOfAttackRadians: 0.1,
        altitudeMeters: 1230,
        temperatureOffsetKelvin: 0,
        relativeHumidity: 0.9,
      }),
    );

    vapor.dispose();
  });

  it("turns the flight's sideslip, from the right, into its own, from +z", () => {
    const flight = new Flight({ sideslipRadians: 0.05 });
    const vapor = new WingVapor({ flight });

    render(vapor, 1);

    expect(vapor.state.field.flowZ).toBeCloseTo(Math.sin(0.05), 12);

    vapor.dispose();
  });

  it("flies only what is written with no flight", () => {
    const vapor = new WingVapor({ airspeedMetersPerSecond: 80 });

    render(vapor, 1);

    expect(vapor.state.field.speedMetersPerSecond).toBe(80);

    vapor.dispose();
  });

  it("takes the settings with the flight's signs", () => {
    const vapor = new WingVapor({ sideslipRadians: 0.05 });

    expect(vapor.state.field.flowZ).toBeCloseTo(Math.sin(0.05), 12);

    vapor.dispose();
  });

  it("puts a setting left out back to its default", () => {
    const vapor = new WingVapor({ airspeedMetersPerSecond: 80, exposure: 2 });

    vapor.setSettings({ exposure: 2 });

    expect(vapor.state.field.speedMetersPerSecond).toBe(300);
    expect(vapor.uniforms.exposure.value).toBe(2);

    vapor.dispose();
  });
});
