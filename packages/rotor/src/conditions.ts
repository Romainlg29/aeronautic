import { moistAir, takeSettings } from "@aeronautic/core";
import type { InstancedBufferAttribute } from "three";
import { VORTEX_RADIANS, type VortexUniforms } from "./drawing/vortexMaterial";
import { writeLight, type Scatterer } from "./drawing/lookUniforms";
import { fallSpeed, grainExtinction, liftRings } from "./lifting";
import { inducedVelocity, rotorThrust, weight } from "./momentum";
import { outwash } from "./outwash";
import type { Rotor } from "./Rotor";
import type { RotorSettings } from "./rotorOptions";
import { resolveSurface } from "./surfaces";
import {
  coreRadius,
  tipCirculation,
  vortexCloud,
  wakeGeometry,
  type TipVortexInput,
} from "./tipVortices";
import {
  defaultRotorAir,
  defaultRotorFlight,
  defaultRotorGeometry,
  defaultRotorGround,
  defaultRotorLook,
} from "./types";

// What the rotor, the day and the ground come to, worked out again only when
// one of them changes. See docs/design/rotor.md

/** Ages the vortices' cloud is worked out at; between them it is a line */
const CLOUD_AGES = 24;

/** Thinner than this, a vortex's cloud is not seen */
const LEAST_DEPTH = 1e-3;

/** Droplets of a micron or two scatter forward, as wing-vapor's */
const DROPLETS: Scatterer = {
  albedo: [1, 1, 1],
  asymmetry: 0.75,
  groundReflectance: 0.2,
};

/**
 * Take the settings, each at its default where it is left out.
 * @param rotor Whose they are
 * @param settings What was given
 * @internal
 */
export const readSettings = (rotor: Rotor, settings: RotorSettings) => {
  rotor._geometry = takeSettings(defaultRotorGeometry(), settings);
  rotor._flight = takeSettings(defaultRotorFlight(), settings);
  rotor._air = takeSettings(defaultRotorAir(), settings);
  rotor._ground = takeSettings(defaultRotorGround(), settings);
  rotor._look = takeSettings(defaultRotorLook(), settings);
  rotor._surface = resolveSurface(rotor._ground.surface);
  rotor.timeScale = settings.timeScale ?? 1;
};

/**
 * Hand the light and the shape to the shaders.
 * @param rotor Whose they are
 * @internal
 */
export const writeLook = (rotor: Rotor) => {
  const { _geometry: geometry, _look: look, _surface: surface } = rotor;
  const blades = rotor._bladeUniforms;
  const turn = geometry.clockwise ? -1 : 1;
  const coning = Math.tan(geometry.coningRadians);

  blades.blades.value = Math.max(Math.round(geometry.blades), 1);
  blades.radius.value = geometry.radiusMeters;
  blades.root.value = Math.min(geometry.rootMeters, geometry.radiusMeters);
  blades.chord.value = geometry.chordMeters;
  blades.pitch.value = geometry.bladePitchRadians;
  blades.twist.value = geometry.twistRadians;
  blades.coning.value = coning;
  blades.turn.value = turn;
  blades.color.value.setRGB(...look.bladeColor);

  const vortices = rotor._vortexUniforms;

  vortices.blades.value = blades.blades.value;
  vortices.turn.value = turn;
  vortices.radius.value = geometry.radiusMeters;
  vortices.tipHeight.value = geometry.radiusMeters * coning;

  const [x, y, z] = look.sunDirection;

  rotor._sunHeight = y / Math.max(Math.sqrt(x * x + y * y + z * z), 1e-6);
  writeLight(rotor._dustLight, look, surface, rotor._sunHeight);
  writeLight(rotor._vaporLight, look, DROPLETS, rotor._sunHeight);
};

/** The path the vortices take, a radian behind each blade. */
const writePath = (
  uniforms: VortexUniforms,
  rotor: Rotor,
  input: TipVortexInput,
) => {
  const { _flight: flight, _geometry: geometry } = rotor;
  const wake = wakeGeometry(input, geometry.twistRadians);
  const speed = Math.max(input.rotorSpeedRadiansPerSecond, 1e-3);
  const { thrustNewtons, inducedMetersPerSecond } = rotor.state;

  // Landgrebe measured hovers: flying along, less air goes down
  const hover = inducedVelocity(
    thrustNewtons,
    geometry.radiusMeters,
    input.densityKilogramsPerCubicMeter,
  );
  const share = hover > 0 ? inducedMetersPerSecond / hover : 0;
  const airspeed = Math.max(flight.airspeedMetersPerSecond, 0);
  const level = Math.cos(flight.sideslipRadians) * airspeed;

  uniforms.contraction.value = wake.contraction;
  uniforms.sinkBefore.value = wake.sinkBefore * geometry.radiusMeters * share;
  uniforms.sinkAfter.value = wake.sinkAfter * geometry.radiusMeters * share;
  uniforms.drift.value
    .set(
      Math.cos(flight.angleOfAttackRadians) * level,
      Math.sin(flight.angleOfAttackRadians) * level,
      Math.sin(flight.sideslipRadians) * airspeed,
    )
    .divideScalar(speed);
};

/** The cloud along a vortex, written on its ribbon. Returns if there is any */
const writeCloud = (rotor: Rotor, input: TipVortexInput): boolean => {
  const { _air: air, vortices } = rotor;
  const circulation = tipCirculation(input);
  const day = moistAir(
    air.altitudeMeters,
    air.relativeHumidity,
    air.temperatureOffsetKelvin,
  );
  const speed = Math.max(input.rotorSpeedRadiansPerSecond, 1e-3);
  const clouds = Array.from({ length: CLOUD_AGES + 1 }, (_unused, age) =>
    vortexCloud(
      day,
      circulation,
      coreRadius(
        input.disc.chordMeters,
        circulation,
        ((age / CLOUD_AGES) * VORTEX_RADIANS) / speed,
      ),
    ),
  );
  const places = vortices.geometry.getAttribute("position");
  const written = vortices.geometry.getAttribute(
    "vortexCloud",
  ) as InstancedBufferAttribute;

  for (let corner = 0; corner < places.count; corner++) {
    const age = places.getY(corner) * CLOUD_AGES;
    const from = clouds[Math.min(Math.floor(age), CLOUD_AGES - 1)];
    const to = clouds[Math.min(Math.floor(age), CLOUD_AGES - 1) + 1];
    const share = age - Math.min(Math.floor(age), CLOUD_AGES - 1);

    written.setXY(
      corner,
      from.extinctionMeters +
        (to.extinctionMeters - from.extinctionMeters) * share,
      from.sigmaMeters + (to.sigmaMeters - from.sigmaMeters) * share,
    );
  }

  written.needsUpdate = true;

  return (
    clouds[0].extinctionMeters >
    LEAST_DEPTH * Math.max(clouds[0].sigmaMeters, 0)
  );
};

/** What the vortices' cloud depends on, coarse enough that a hover holds it */
const cloudKey = (rotor: Rotor, input: TipVortexInput): string => {
  const { _air: air, _geometry: geometry } = rotor;

  return [
    tipCirculation(input).toFixed(1),
    input.rotorSpeedRadiansPerSecond.toFixed(1),
    geometry.chordMeters,
    Math.round(air.altitudeMeters / 50),
    air.relativeHumidity.toFixed(3),
    air.temperatureOffsetKelvin.toFixed(1),
  ].join();
};

/**
 * Work out the lift, the downwash, what it lifts and the vortices.
 * @param rotor Whose they are
 * @internal
 */
export const work = (rotor: Rotor) => {
  const { _geometry: geometry, _flight: flight, _air: air } = rotor;
  const speed = Math.abs(flight.rotorSpeedRadiansPerSecond);
  const density = moistAir(
    air.altitudeMeters,
    air.relativeHumidity,
    air.temperatureOffsetKelvin,
  ).densityKilogramsPerCubicMeter;
  const thrustNewtons = rotorThrust(
    geometry,
    flight.thrustNewtons ?? weight(geometry.massKilograms, flight.loadFactor),
    speed,
    density,
  );
  const input = {
    disc: geometry,
    thrustNewtons,
    rotorSpeedRadiansPerSecond: speed,
    densityKilogramsPerCubicMeter: density,
  };

  rotor._outwash = outwash({
    thrustNewtons,
    radiusMeters: geometry.radiusMeters,
    heightMeters: rotor._heightMeters,
    densityKilogramsPerCubicMeter: density,
    airspeedMetersPerSecond: flight.airspeedMetersPerSecond,
  });
  rotor._liftedKilogramsPerSecond = liftRings(
    rotor._outwash,
    rotor._surface,
    density,
    rotor._liftedShares,
  );
  rotor._fallMetersPerSecond = fallSpeed(rotor._surface, density);
  rotor._grainExtinction = grainExtinction(rotor._surface);

  const key = cloudKey(rotor, input);

  if (key !== rotor._cloudKey) {
    rotor._cloudKey = key;
    rotor._vorticesCondense = writeCloud(rotor, input);
  }

  rotor._setState({
    thrustNewtons,
    inducedMetersPerSecond: rotor._outwash.inducedMetersPerSecond,
    outwashMetersPerSecond: rotor._outwash.peakMetersPerSecond,
    heightMeters: rotor._heightMeters,
    liftedKilogramsPerSecond: rotor._liftedKilogramsPerSecond,
    tipCirculation: tipCirculation(input),
    vorticesCondense: rotor._vorticesCondense,
  });
  writePath(rotor._vortexUniforms, rotor, input);
};
