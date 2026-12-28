import {
  AIR_GAS_CONSTANT,
  buoyancyFrequency,
  chromaticityRgb,
  densityRatio,
  extinction,
  glareScattered,
  planckian,
  standardAtmosphere,
} from "@aeronautic/core";
import type { Countermeasures } from "./Countermeasures";
import {
  chaffCrossSection,
  chaffFallSpeed,
  dipoleCount,
  dipoleTilt,
  dipoleTumbleRate,
} from "./chaff";
import {
  burnTime,
  flameRadiance,
  flareAtPressure,
  luminousPerBand,
  trailColors,
} from "./flare";
import { SMOKE_POINTS } from "./smoke";
import { TRAIL_COLOR_E_FOLDS } from "./trail";

// What the flare's make, the payload, the day and the observer come to,
// worked out again only when one of them changes

/**
 * The make's light per band, its colour, and its trail's as it cools.
 * @param countermeasures Whose it is
 * @internal
 */
export const writeFlare = (countermeasures: Countermeasures) => {
  const flare = countermeasures._flare;
  const color = chromaticityRgb(planckian(flare.temperatureKelvin));

  countermeasures._make.luminousPerBand = luminousPerBand(flare);
  countermeasures._make.radiance = flameRadiance(flare);
  countermeasures._color = color;
  countermeasures._smokeUniforms.anisotropy.value = flare.smokeAsymmetry;
  const cooling = trailColors(
    flare,
    (temperatureKelvin) => chromaticityRgb(planckian(temperatureKelvin)),
    TRAIL_COLOR_E_FOLDS,
    1,
  );

  countermeasures._trailUniforms.hot.value.fromArray(cooling, 0);
  countermeasures._trailUniforms.cool.value.fromArray(cooling, 3);

  for (const light of countermeasures._lights) light.color.setRGB(...color);

  writeBurn(countermeasures);
};

/**
 * The flare as it burns in this air, slower as it thins, and how long it
 * takes: lit a moment after it leaves, out its burn after that.
 * @param countermeasures Whose it is
 */
const writeBurn = (countermeasures: Countermeasures) => {
  const lit = flareAtPressure(
    countermeasures._flare,
    countermeasures._pressurePascals,
  );
  const burnSeconds = burnTime(lit);

  countermeasures._lit = lit;
  countermeasures._burnSeconds = burnSeconds;
  countermeasures._endSeconds = lit.ignitionDelaySeconds + burnSeconds;

  // Its points to the burnout's, past the first, one left for its head
  countermeasures._smokeEverySeconds = burnSeconds / (SMOKE_POINTS - 2);
};

/**
 * How fast the chaff sinks and turns in this air, and the light it stops.
 * @param countermeasures Whose it is
 * @internal
 */
const writeChaff = (countermeasures: Countermeasures) => {
  const chaff = countermeasures._chaff;
  const air = {
    temperatureKelvin: countermeasures._temperatureKelvin,
    densityKilogramsPerCubicMeter:
      countermeasures._densityKilogramsPerCubicMeter,
    turbulenceSquareMetersPerCubicSecond:
      countermeasures._air.turbulenceSquareMetersPerCubicSecond,
  };
  const fall = chaffFallSpeed(
    chaff,
    air.temperatureKelvin,
    air.densityKilogramsPerCubicMeter,
  );

  countermeasures._chaffFallMetersPerSecond = fall;
  countermeasures._chaffSectionSquareMeters = chaffCrossSection(chaff);
  countermeasures._chaffCount = dipoleCount(chaff);
  countermeasures._chaffTumbleRadiansPerSecond = dipoleTumbleRate(
    chaff,
    air.turbulenceSquareMetersPerCubicSecond,
  );
  countermeasures._chaffTiltRadians = dipoleTilt(chaff, fall, air);
};

/**
 * The air's density and extinction, from the shared flight or the altitude.
 * @param countermeasures Whose it is
 * @internal
 */
export const writeAir = (countermeasures: Countermeasures) => {
  const { visibilityMeters, altitudeMeters } = countermeasures._air;
  const values = countermeasures.flight?.values;
  const air = values ?? standardAtmosphere(altitudeMeters);

  countermeasures._pressurePascals = air.pressurePascals;
  countermeasures._temperatureKelvin = air.temperatureKelvin;
  countermeasures._densityKilogramsPerCubicMeter =
    values?.densityKilogramsPerCubicMeter ??
    air.pressurePascals / (AIR_GAS_CONSTANT * air.temperatureKelvin);
  countermeasures._buoyancyRadiansPerSecond = buoyancyFrequency(
    values?.altitudeMeters ?? altitudeMeters,
    values?.temperatureOffsetKelvin,
  );
  countermeasures._extinction = extinction(
    visibilityMeters,
    values?.densityRatio ?? densityRatio(altitudeMeters),
  );

  const { rayleigh, aerosol } = countermeasures._extinction;

  countermeasures._smokeUniforms.haze.value.set(
    rayleigh[0] + aerosol[0],
    rayleigh[1] + aerosol[1],
    rayleigh[2] + aerosol[2],
  );

  writeBurn(countermeasures);
  writeChaff(countermeasures);
};

/**
 * The eye's glare, for the observer, and the daylight on the smoke.
 * @param countermeasures Whose it is
 * @internal
 */
export const writeLook = (countermeasures: Countermeasures) => {
  const { _look: observer, _glareUniforms: uniforms } = countermeasures;

  countermeasures._scattered = glareScattered(observer);
  uniforms.age.value = 1 + (observer.ageYears / 62.5) ** 4;
  uniforms.pigmentation.value = observer.pigmentation;

  const { sunDirection, sun, sky } = countermeasures._smokeUniforms;

  sunDirection.value.fromArray(observer.sunDirection).normalize();
  sun.value.fromArray(observer.sunColor).multiplyScalar(observer.sunIntensity);
  sky.value.fromArray(observer.skyColor).multiplyScalar(observer.skyIntensity);
};

/**
 * Take the flight and the air from the shared flight, if it changed.
 * @param countermeasures Whose it is
 * @internal
 */
export const readFlight = (countermeasures: Countermeasures) => {
  const { flight, _air: air } = countermeasures;

  if (
    !flight ||
    (flight === countermeasures._readFrom &&
      flight.version === countermeasures._readVersion)
  ) {
    return;
  }

  countermeasures._readFrom = flight;
  countermeasures._readVersion = flight.version;

  const values = flight.values;

  countermeasures._flight = {
    airspeedMetersPerSecond: values.airspeedMetersPerSecond,
    angleOfAttackRadians: values.angleOfAttackRadians,
    sideslipRadians: values.sideslipRadians,
    loadFactor: values.loadFactor,
  };

  // The burn and the fall are worked out again only for new air: most
  // writes are the stick's
  if (
    values.altitudeMeters !== air.altitudeMeters ||
    values.pressurePascals !== countermeasures._pressurePascals ||
    values.temperatureKelvin !== countermeasures._temperatureKelvin ||
    values.densityKilogramsPerCubicMeter !==
      countermeasures._densityKilogramsPerCubicMeter
  ) {
    countermeasures._air = { ...air, altitudeMeters: values.altitudeMeters };
    writeAir(countermeasures);
  }
};
