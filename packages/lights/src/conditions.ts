import {
  AEROSOL_ALBEDO,
  AEROSOL_ASYMMETRY,
  chromaticityRgb,
  densityRatio,
  extinction,
  glareScattered,
  planckian,
} from "@aeronautic/core";
import type { SpotLight } from "three";
import type { Lights } from "./Lights";
import { beamHalfAngles, beamRange } from "./beam";
import type { PlacedBeam } from "./placed";
import { LAMP_LENS_METERS } from "./placement";

// What the dials, the day and the observer come to, worked out again only
// when one of them changes

/**
 * The faintest luminance worth drawing, on the display: 10 bits' step
 * @internal
 */
export const FLOOR = 1 / 1024;

/** The longest a beam's hull is drawn, metres */
const MAX_BEAM_METERS = 20_000;

/**
 * Each light's colour, from its chromaticity or its temperature.
 * @param lights Whose they are
 * @internal
 */
export const writeColors = (lights: Lights) => {
  const navigation = lights._navigation;
  const anticollision = lights._anticollision;
  const sides = {
    left: chromaticityRgb(navigation.red),
    right: chromaticityRgb(navigation.green),
    aft: chromaticityRgb(planckian(navigation.whiteTemperatureKelvin)),
  };
  const flashRed = chromaticityRgb(anticollision.red);
  const flashWhite = chromaticityRgb(
    planckian(anticollision.whiteTemperatureKelvin),
  );

  for (const light of lights._navigationLights) {
    light.color = sides[light.side];
  }

  for (const light of lights._flashLights) {
    light.color = light.red ? flashRed : flashWhite;
  }

  for (const beam of lights._beamLights) {
    beam.color = chromaticityRgb(planckian(beam.lamp.temperatureKelvin));
  }

  for (const { color, point } of lights._allLights) {
    point?.color.setRGB(...color);
  }
};

/**
 * The eye's glare, for the observer.
 * @param lights Whose it is
 * @internal
 */
export const writeLook = (lights: Lights) => {
  const { _look: observer, _glareUniforms: uniforms } = lights;

  lights._scattered = glareScattered(observer);
  uniforms.age.value = 1 + (observer.ageYears / 62.5) ** 4;
  uniforms.pigmentation.value = observer.pigmentation;
};

/**
 * How far and how wide a beam shows in this air.
 * @param lights Whose it is
 * @param beam The beam
 * @param floor The faintest worth drawing, in the scene's units
 */
const writeBeam = (lights: Lights, beam: PlacedBeam, floor: number) => {
  const { uniforms, lamp } = beam;
  const air = lights._extinction;
  const range = beamRange(lamp, air, floor);

  // A ray past the lamp at h collects at most I share β p π / h of its light,
  // and passes no nearer than the lens: outside the share where that is below
  // the floor, at the lens, there is nothing to draw
  const [across, up] = beamHalfAngles(
    lamp,
    LAMP_LENS_METERS / (Math.PI * Math.max(range, 1e-6)),
  );

  uniforms.tangents.value.set(Math.tan(across), Math.tan(up));
  uniforms.length.value = Math.min(Math.max(range, 1), MAX_BEAM_METERS);
  uniforms.inverse.value.set(
    360 / (lamp.spreadDegrees[0] * Math.PI),
    360 / (lamp.spreadDegrees[1] * Math.PI),
  );
  uniforms.rayleigh.value.fromArray(air.rayleigh);
  uniforms.aerosol.value.fromArray(air.aerosol);
  uniforms.albedo.value = AEROSOL_ALBEDO;
  uniforms.asymmetry.value = AEROSOL_ASYMMETRY;
  uniforms.lensMeters.value = LAMP_LENS_METERS;

  // The spot light as wide as the cone, its pattern the Gaussian
  const angle = Math.max(across, up);

  beam.tangent.value = Math.tan(angle);
  beam.inverse.value.copy(uniforms.inverse.value);

  if (beam.point) (beam.point as SpotLight).angle = angle;
};

/**
 * The air's extinction, and the beams' cones for it.
 * @param lights Whose they are
 * @internal
 */
export const writeAir = (lights: Lights) => {
  const { altitudeMeters, visibilityMeters } = lights._air;
  const density = lights.source
    ? lights._density
    : densityRatio(altitudeMeters);
  const floor =
    FLOOR / Math.max(lights._look.exposure * lights._display, 1e-12);

  lights._extinction = extinction(visibilityMeters, density);

  for (const beam of lights._beamLights) writeBeam(lights, beam, floor);
};

/**
 * Take the altitude, the air's density and the gear from the shared flight,
 * if it changed.
 * @param lights Whose they are
 * @internal
 */
export const readSource = (lights: Lights) => {
  const { source } = lights;

  if (
    !source ||
    (source === lights._readFrom && source.version === lights._readVersion)
  ) {
    return;
  }

  lights._readFrom = source;
  lights._readVersion = source.version;

  const { gear, densityRatio: density, altitudeMeters } = source.values;

  lights._gear = gear;

  if (
    density !== lights._density ||
    altitudeMeters !== lights._air.altitudeMeters
  ) {
    lights._density = density;
    lights._air = { ...lights._air, altitudeMeters };
    writeAir(lights);
  }
};
