import { describe, expect, it } from "vitest";
import {
  AFTERBURNER_MAX_THROTTLE,
  burnerLit,
  clampThrottle,
  dryTemperature,
  plumeAdaptation,
  PLUME_LIGHT_OFF,
  PLUME_MAX_ADAPTATION,
  PLUME_MIN_REHEAT,
  PLUME_PHOTOPIC_KELVIN,
  jetCentreline,
  jetHalfWidth,
} from "../src/plumeProfile";
import { jetState } from "../src/jetState";
import { sonicDistance } from "../src/jet/air";
import { sootFormation } from "../src/jet/soot";
import {
  plumeLod,
  plumeScreenSpan,
  PLUME_LOD_CULLED,
  PLUME_LOD_FAR,
  PLUME_LOD_MID,
  PLUME_LOD_NEAR,
} from "../src/plumeLevels";
import {
  defaultAfterburnerParams,
  defaultAfterburnerProfile,
} from "../src/types";

const profile = defaultAfterburnerProfile();

// Full power, the burner and all
const FULL = AFTERBURNER_MAX_THROTTLE;

describe("burnerLit", () => {
  it("is out below the threshold, all the way to military power", () => {
    expect(burnerLit(profile.burnerThreshold - 0.01, profile)).toBe(0);
    expect(burnerLit(0, profile)).toBe(0);
    expect(burnerLit(1, profile)).toBe(0);
  });

  it("is fully in at the end of the travel", () => {
    expect(burnerLit(AFTERBURNER_MAX_THROTTLE, profile)).toBeCloseTo(1);
  });

  it("fades its first zone in just past the threshold", () => {
    const lighting = burnerLit(
      profile.burnerThreshold + PLUME_LIGHT_OFF / 2,
      profile,
    );

    const lit = burnerLit(profile.burnerThreshold + PLUME_LIGHT_OFF, profile);

    expect(lighting).toBeGreaterThan(0);
    expect(lighting).toBeLessThan(PLUME_MIN_REHEAT);
    expect(lit).toBeGreaterThanOrEqual(PLUME_MIN_REHEAT);
    expect(lit).toBeLessThan(0.5);
  });

  it("stages in between, and never past one", () => {
    let last = 0;

    for (let throttle = 1; throttle <= 1.2; throttle += 0.005) {
      const lit = burnerLit(throttle, profile);

      expect(lit).toBeGreaterThanOrEqual(last);
      expect(lit).toBeLessThanOrEqual(1);

      last = lit;
    }
  });

  it("survives a threshold set at full travel, where the span degenerates", () => {
    const stepped = { ...profile, burnerThreshold: AFTERBURNER_MAX_THROTTLE };

    expect(Number.isFinite(burnerLit(AFTERBURNER_MAX_THROTTLE, stepped))).toBe(
      true,
    );
  });
});

describe("clampThrottle", () => {
  it("holds the throttle inside its travel", () => {
    expect(clampThrottle(-1)).toBe(0);
    expect(clampThrottle(0.4)).toBe(0.4);
    expect(clampThrottle(1.05)).toBe(1.05);
    expect(clampThrottle(3)).toBe(AFTERBURNER_MAX_THROTTLE);
  });

  it("reads anything that is not a number as idle", () => {
    expect(clampThrottle(Number.NaN)).toBe(0);
    expect(clampThrottle(Infinity)).toBe(0);
  });
});

describe("dry thrust", () => {
  const params = defaultAfterburnerParams();

  it("runs hotter the harder the dry engine is pushed", () => {
    const idle = jetState(params, 0, profile);
    const half = jetState(params, 0.5, profile);
    const military = jetState(params, 1, profile);

    expect(idle.exitTemperatureKelvin).toBeLessThan(half.exitTemperatureKelvin);
    expect(half.exitTemperatureKelvin).toBeLessThan(
      military.exitTemperatureKelvin,
    );
    expect(military.exitTemperatureKelvin).toBeCloseTo(
      params.dryTemperatureKelvin,
    );
  });

  it("leaves a little over the air at idle", () => {
    const ambient = 288.15;

    expect(dryTemperature(params, 0, profile, ambient)).toBeCloseTo(
      ambient +
        (params.dryTemperatureKelvin - ambient) * profile.idleTemperature,
    );
  });

  it("opens the camera up for a burner just lit, and not before", () => {
    const military = jetState(params, 1, profile);
    const lightOff = jetState(params, 1.04, profile);
    const full = jetState(params, AFTERBURNER_MAX_THROTTLE, profile);

    expect(military.adaptation).toBe(1);
    expect(lightOff.adaptation).toBeGreaterThan(1);
    expect(full.adaptation).toBeCloseTo(1);
  });

  it("glows instead, brighter the harder the engine runs", () => {
    const idle = jetState(params, 0, profile);
    const military = jetState(params, 1, profile);

    expect(idle.glow).toBeGreaterThan(0);
    expect(military.glow).toBeGreaterThan(idle.glow);
  });

  it("drowns the glow once the burner lights", () => {
    expect(jetState(params, 1.04, profile).glow).toBe(0);
    expect(jetState(params, AFTERBURNER_MAX_THROTTLE, profile).glow).toBe(0);
  });

  it("fills the pipe with the burner's flame instead", () => {
    expect(jetState(params, 1, profile).pipeFlame).toBe(0);
    expect(
      jetState(params, AFTERBURNER_MAX_THROTTLE, profile).pipeFlame,
    ).toBeCloseTo(params.sootPerMeter);
  });

  it("shows no diamonds until the burner relights the train", () => {
    const military = jetState(params, 1, profile);
    const full = jetState(params, AFTERBURNER_MAX_THROTTLE, profile);

    expect(military.shockHeat).toBe(0);
    expect(military.compression).toBe(1);
    expect(full.shockHeat).toBeGreaterThan(0);
  });

  it("never opens up for a rocket, which has no dry state", () => {
    const rocket = { ...profile, burnerThreshold: 0 };

    expect(jetState(params, 0, rocket).adaptation).toBe(1);
    expect(jetState(params, 0, rocket).glow).toBe(0);
  });
});

describe("plumeAdaptation", () => {
  it("is one when the plume is as hot as at full power, or hotter", () => {
    expect(plumeAdaptation(1700, 1700, 0.6)).toBe(1);
    expect(plumeAdaptation(2000, 1700, 0.6)).toBe(1);
  });

  it("is one when the camera does not follow", () => {
    expect(plumeAdaptation(800, 1700, 0)).toBe(1);
  });

  it("follows Wien's law all the way when it follows fully", () => {
    expect(plumeAdaptation(1200, 1700, 1)).toBeCloseTo(
      Math.exp(PLUME_PHOTOPIC_KELVIN * (1 / 1200 - 1 / 1700)),
    );
  });

  it("is bounded however cold the plume", () => {
    expect(plumeAdaptation(1, 1700, 1)).toBe(PLUME_MAX_ADAPTATION);
  });
});

describe("burnerLit, for a rocket", () => {
  it("is always lit when there is no burner to light", () => {
    const rocket = { ...profile, burnerThreshold: 0 };

    expect(burnerLit(0, rocket)).toBe(1);
    expect(burnerLit(0.5, rocket)).toBe(1);
  });
});

const params = defaultAfterburnerParams();

describe("jetState at the nozzle", () => {
  it("leaves a matched nozzle at its own Mach number and radius", () => {
    const matched = { ...params, pressureRatio: 1 };
    const state = jetState(matched, FULL, { ...profile, idlePressure: 1 });

    expect(state.mach).toBeCloseTo(matched.exitMach, 5);
    expect(state.radiusMeters).toBeCloseTo(matched.nozzleRadiusMeters, 5);
    expect(state.temperatureKelvin).toBeCloseTo(
      matched.exitTemperatureKelvin,
      3,
    );
  });

  it("expands an underexpanded jet: faster, colder and wider", () => {
    const state = jetState({ ...params, pressureRatio: 2 }, FULL, profile);

    expect(state.mach).toBeGreaterThan(params.exitMach);
    expect(state.temperatureKelvin).toBeLessThan(params.exitTemperatureKelvin);
    expect(state.radiusMeters).toBeGreaterThan(params.nozzleRadiusMeters);
  });

  it("pinches an overexpanded one", () => {
    const state = jetState({ ...params, pressureRatio: 0.6 }, FULL, profile);

    expect(state.mach).toBeLessThan(params.exitMach);
    expect(state.radiusMeters).toBeLessThan(params.nozzleRadiusMeters);
  });

  it("spaces the shock cells as Pack's formula does", () => {
    const state = jetState(params, FULL, profile);

    expect(state.shockSpacingMeters).toBeCloseTo(
      1.306 * 2 * state.radiusMeters * Math.sqrt(state.mach ** 2 - 1),
      6,
    );
  });

  it("makes no shock train in a subsonic jet", () => {
    const state = jetState(
      { ...params, exitMach: 0.6, pressureRatio: 1 },
      FULL,
      profile,
    );

    expect(state.shockHeat).toBe(0);
  });
});

describe("jetState down the plume", () => {
  it("grows the potential core with the Mach number", () => {
    const slow = jetState(
      { ...params, pressureRatio: 1, exitMach: 1.2 },
      FULL,
      profile,
    );
    const fast = jetState(
      { ...params, pressureRatio: 1, exitMach: 2.5 },
      FULL,
      profile,
    );

    expect(fast.coreLengthMeters / fast.radiusMeters).toBeGreaterThan(
      slow.coreLengthMeters / slow.radiusMeters,
    );
  });

  it("is shorter on dry thrust than in full reheat", () => {
    expect(jetState(params, 0.3, profile).reachMeters).toBeLessThan(
      jetState(params, FULL, profile).reachMeters,
    );
  });

  it("scales every length with the engine", () => {
    const one = jetState(params, FULL, profile);
    const two = jetState(params, FULL, profile, 2);

    expect(two.coreLengthMeters).toBeCloseTo(one.coreLengthMeters * 2, 6);
    expect(two.reachMeters).toBeCloseTo(one.reachMeters * 2, 6);
    expect(two.velocityMetersPerSecond).toBeCloseTo(
      one.velocityMetersPerSecond,
      6,
    );
  });
});

describe("jetHalfWidth and jetCentreline", () => {
  const state = jetState(defaultAfterburnerParams(), FULL, profile);

  it("leaves the lip at the jet's radius, at full strength", () => {
    expect(jetHalfWidth(0, state)).toBeCloseTo(state.radiusMeters);
    expect(jetCentreline(0, state)).toBeCloseTo(1);
  });

  it("decays as one over the distance far downstream", () => {
    const x = state.coreLengthMeters * 20;

    expect(jetCentreline(x, state) * (x / state.coreLengthMeters)).toBeCloseTo(
      1,
      3,
    );
  });

  it("spreads faster once the core has closed", () => {
    const core = state.coreLengthMeters;

    const before = jetHalfWidth(core, state) - jetHalfWidth(core - 1, state);
    const after = jetHalfWidth(core + 1, state) - jetHalfWidth(core, state);

    expect(after).toBeGreaterThan(before);
  });
});

describe("plumeScreenSpan", () => {
  it("is the length over the distance, in screen heights", () => {
    expect(plumeScreenSpan(9, 900, 1)).toBeCloseTo(0.01);
  });

  it("fills the screen when the camera is inside the plume", () => {
    expect(plumeScreenSpan(9, 0, 1)).toBe(Infinity);
  });
});

describe("plumeLod", () => {
  const screenScale = 1;
  const limits = {
    minScreenFraction: 0.001,
    detailDistanceMeters: 900,
    cheapDistanceMeters: 3000,
  };

  it("marches what is near", () => {
    expect(plumeLod(9, 100, screenScale, limits)).toBe(PLUME_LOD_NEAR);
  });

  it("drops the eddies past the detail distance", () => {
    expect(plumeLod(9, 1500, screenScale, limits)).toBe(PLUME_LOD_MID);
  });

  it("drops the march past the cheap distance", () => {
    expect(plumeLod(9, 4000, screenScale, limits)).toBe(PLUME_LOD_FAR);
  });

  it("drops an engine that is not running however near it is", () => {
    expect(plumeLod(0, 10, screenScale, limits)).toBe(PLUME_LOD_CULLED);
  });

  it("answers the screen floor before the distance tiers", () => {
    // Well past the cheap distance, so the far tier would otherwise claim it
    expect(plumeLod(9, 50000, screenScale, limits)).toBe(PLUME_LOD_CULLED);
  });

  // The floor and the one-sample tier drift apart the moment the plume's length
  // changes without them: under a 0.25% floor a 9 m flame is culled two
  // kilometres inside the cheap distance, before it ever reaches the tier
  it("leaves the one-sample tier something to draw at the defaults", () => {
    // What the default flame still spans where the marching is dropped
    // Read off the defaults rather than written down, so changing the plume's
    // length is what fails this rather than a comment going quietly stale
    const atChangeover = plumeScreenSpan(
      jetState(defaultAfterburnerParams(), FULL, profile).reachMeters,
      3000,
      screenScale,
    );

    expect(atChangeover).toBeGreaterThan(limits.minScreenFraction);
  });
});

describe("sootFormation", () => {
  it("leaves the sea level look alone", () => {
    expect(sootFormation(1, 1, 1)).toBe(1);
  });

  it("falls away for a jet as the air thins", () => {
    expect(sootFormation(0.3, 1, 1)).toBeLessThan(0.2);
  });

  it("leaves a rocket's alone, its chamber setting the pressure", () => {
    expect(sootFormation(0.3, 1, 0)).toBe(1);
  });

  it("makes none for a jet whose exhaust is too cool to be a flame", () => {
    expect(sootFormation(1, 1, 1, 1000)).toBe(0);
    expect(sootFormation(1, 1, 1, 1700)).toBe(1);
    expect(sootFormation(1, 1, 0, 1000)).toBe(1);
  });

  it("leaves a jet in full reheat its soot, and dry or lighting none", () => {
    const params = defaultAfterburnerParams();
    const lighting = profile.burnerThreshold + PLUME_LIGHT_OFF * 0.5;

    const full = jetState(params, AFTERBURNER_MAX_THROTTLE, profile, 1);

    expect(full.sootFormed).toBeCloseTo(1);
    expect(jetState(params, lighting, profile, 1).sootFormed).toBe(0);
    expect(jetState(params, 0.5, profile, 1).sootFormed).toBe(0);
  });
});

describe("jetState's friction heat", () => {
  const params = defaultAfterburnerParams();

  it("is a quarter of the jet's kinetic energy over the air", () => {
    const state = jetState(params, FULL, profile);
    const gasConstant = 8314.46 / params.molarMassGramsPerMole;
    const cp = (params.gamma * gasConstant) / (params.gamma - 1);

    expect(state.kineticKelvin).toBeCloseTo(
      state.velocityMetersPerSecond ** 2 / (8 * cp),
      3,
    );
    expect(state.kineticKelvin).toBeGreaterThan(100);
  });

  it("falls as the air moves with the jet", () => {
    const standing = jetState(params, FULL, profile);
    const flying = jetState(params, FULL, {
      ...profile,
      airspeedMetersPerSecond: 300,
    });

    expect(flying.kineticKelvin).toBeLessThan(standing.kineticKelvin);
  });
});

describe("sonicDistance", () => {
  // Air's γR, and a reheat's jet at sea level
  const gammaR = 1.3 * 287;

  it("ends the train of a jet never supersonic over the air at its exit", () => {
    expect(sonicDistance(200, 1500, 288, gammaR)).toBe(0);
  });

  it("goes sonic a couple of cores down a fighter's reheat", () => {
    const cores = sonicDistance(1272, 1586, 288, gammaR);

    expect(cores).toBeGreaterThan(1.8);
    expect(cores).toBeLessThan(2.6);
  });

  it("lasts longer the faster the jet runs over the air", () => {
    expect(sonicDistance(2500, 1586, 288, gammaR)).toBeGreaterThan(
      sonicDistance(1272, 1586, 288, gammaR),
    );
  });

  it("ends a fighter's train within a few metres on the ground", () => {
    const params = { ...defaultAfterburnerParams(), nozzleRadiusMeters: 0.29 };
    const full = jetState(params, 1.1, defaultAfterburnerProfile());

    // Where the train is all but gone: a twentieth of its swing
    const end = full.shockLengthMeters * 3;

    expect(end).toBeGreaterThan(4);
    expect(end).toBeLessThan(9);
  });
});
