import {
  THROTTLE_MAX,
  REHEAT_FIRST_ZONE,
  REHEAT_LIGHT_OFF,
  reheatShare,
} from "@aeronautic/core";
import type { JetState } from "./jet/jetTypes";
import type { AfterburnerProfile, AfterburnerParams } from "./types";

// Air, for the ambient side of the mixing layer
/** @internal */
export const AIR_MOLAR_MASS = 28.97;

/** @internal */
export const UNIVERSAL_GAS_CONSTANT = 8314.46;

// Where the half-temperature profile has fallen to nothing worth drawing, in
// half-widths: two to the minus 2.8 squared is under half a percent
/** @internal */
export const PLUME_FIELD_EXTENT = 2.8;

// How far an eddy may push the profile, as a share of the mixing layer
/** @internal */
export const PLUME_EDDY_REACH = 0.35;

// How much air the fuel in the exhaust needs before thin air stops it burning,
// as a share of sea level's density: past about 30 km the plume no longer burns
/** @internal */
export const PLUME_QUENCH_DENSITY = 0.03;

// How steeply a jet's soot falls with the pressure it burns at: high up, the
// yellow glow fades and the blue of the burning gas shows through
/** @internal */
export const PLUME_SOOT_PRESSURE_EXPONENT = 1.5;

/**
 * Where an air-breathing engine's exhaust is hot enough to carry soot, in
 * kelvin: none at the first, all of it by the second. Soot is a flame's, and
 * drawn in cooler gas it would only darken the sky.
 */
export const PLUME_SOOT_FLAME_KELVIN: [number, number] = [1200, 1500];

// The fastest an air-breathing engine's nozzle lets its exhaust leave, as a
// Mach number: its petals open with the ram until they are as wide as they go
/** @internal */
export const PLUME_NOZZLE_MAX_MACH = 2.2;

// The fastest the air may run with the jet, as a share of its speed
// Past this the mixing layer all but stops growing, and the plume never ends
/** @internal */
export const PLUME_MAX_COFLOW = 0.85;

// The far field's half-width spread rate, dr½/dx, for a round jet's temperature
// profile, which is a little wider than its velocity profile's 0.094
/** @internal */
export const PLUME_FAR_SPREAD = 0.11;

// How many e-foldings the shock train has weakened by where the axis goes
// subsonic, past which there can be no shocks: a twentieth of its swing left
/** @internal */
export const PLUME_SHOCK_DECAYS = 3;

/**
 * Hold a value inside a range.
 * @param value The value to hold
 * @param low The bottom of the range
 * @param high The top of it
 * @returns The value, brought inside
 * @internal
 */
export const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

/**
 * Hermite between two edges, as GLSL and WGSL do it.
 * @param low Where it starts climbing
 * @param high Where it reaches one
 * @param value The value
 * @returns 0 to 1
 * @internal
 */
export const smoothstep = (
  low: number,
  high: number,
  value: number,
): number => {
  const blend = clamp((value - low) / (high - low), 0, 1);

  return blend * blend * (3 - 2 * blend);
};

/** The end of the throttle's travel, core's: full reheat. */
export const AFTERBURNER_MAX_THROTTLE = THROTTLE_MAX;

/** The least reheat a lit burner gives, its first zone alone. */
export const PLUME_MIN_REHEAT = REHEAT_FIRST_ZONE;

/** Over how much throttle the first zone lights, so it fades in. */
export const PLUME_LIGHT_OFF = REHEAT_LIGHT_OFF;

/**
 * How much of the afterburner is lit at one throttle setting.
 *
 * Below the threshold there is no reheat, only the dry engine. Past it the
 * first zone lights within `PLUME_LIGHT_OFF` and the rest stage in up to 1.1.
 * A threshold of zero or less is an engine with no burner to light, which is
 * always lit.
 * @param throttle How hard the engine is running, 0 to 1.1
 * @param profile Where the burner lights
 * @returns Zero on dry thrust, one at full burner
 * @example
 * ```tsx
 * import { burnerLit } from "@aeronautic/afterburner/physics";
 * import type { AfterburnerProfile } from "@aeronautic/afterburner";
 *
 * declare const profile: AfterburnerProfile;
 *
 * const result = burnerLit(0.9, profile);
 *
 * console.log(result);
 * ```
 */
export const burnerLit = (
  throttle: number,
  profile: AfterburnerProfile,
): number => reheatShare(throttle, profile.burnerThreshold);

/**
 * How far the burner has lit, as far as the eye can tell: zero on dry thrust,
 * one once its first zone is in, and always one for a rocket.
 * @param burner How much reheat is lit, from `burnerLit`
 * @returns 0 to 1
 * @internal
 */
export const burnerLightOff = (burner: number): number =>
  Math.min(burner / PLUME_MIN_REHEAT, 1);

/**
 * How much of the dry engine's glow is left at idle, against military power.
 */
export const PLUME_IDLE_GLOW = 0.3;

// hc / λk at 555 nm, where the eye is most sensitive: by Wien's law, how
// steeply a glow's luminance falls as it cools, e to the minus this over T
/** @internal */
export const PLUME_PHOTOPIC_KELVIN = 25_900;

// The most a camera opens up for a dim plume, so a cold one cannot blow up
// what little it glows into noise
/** @internal */
export const PLUME_MAX_ADAPTATION = 1e8;

/**
 * How far the camera opens up for a plume dimmer than it is at full power.
 *
 * Planck's law is steep: a dry turbofan's exhaust at 1000 K is a hundred
 * thousandth as bright as its burner at 1700, so a camera exposed for the
 * burner sees nothing at all when it goes out. A real one, filming, meters the
 * plume and opens up, and the dull red of the dry engine shows. This is that,
 * as a share of the way to a camera that would show every plume equally bright.
 * @param meteredKelvin The hottest the gas leaves at now
 * @param fullKelvin And at full power
 * @param adaptation How far the camera follows, 0 not at all to 1 fully
 * @returns A multiplier on the exposure, one at full power
 * @example
 * ```tsx
 * import { plumeAdaptation } from "@aeronautic/afterburner/physics";
 *
 * const result = plumeAdaptation(1400, 2000, 0.5);
 *
 * console.log(result);
 * ```
 */
export const plumeAdaptation = (
  meteredKelvin: number,
  fullKelvin: number,
  adaptation: number,
): number => {
  const exponent =
    clamp(adaptation, 0, 1) *
    PLUME_PHOTOPIC_KELVIN *
    (1 / Math.max(meteredKelvin, 1) - 1 / Math.max(fullKelvin, 1));

  return clamp(Math.exp(exponent), 1, PLUME_MAX_ADAPTATION);
};

/**
 * How hot the dry engine's exhaust is at one throttle setting.
 *
 * A turbine runs hotter the harder it is pushed: at idle the exhaust is little
 * over the air, at military power it is `dryTemperatureKelvin`. Reheat does not
 * change it, being added on top.
 * @param params The engine
 * @param setting The dry throttle, 0 to 1
 * @param profile How much of the heat is left at idle
 * @param ambientKelvin The air's temperature
 * @returns In kelvin
 * @example
 * ```tsx
 * import { dryTemperature } from "@aeronautic/afterburner/physics";
 * import type { AfterburnerParams, AfterburnerProfile } from "@aeronautic/afterburner";
 *
 * declare const params: AfterburnerParams;
 * declare const profile: AfterburnerProfile;
 *
 * const result = dryTemperature(params, 1, profile, 288);
 *
 * console.log(result);
 * ```
 */
export const dryTemperature = (
  params: AfterburnerParams,
  setting: number,
  profile: AfterburnerProfile,
  ambientKelvin: number,
): number => {
  const share =
    profile.idleTemperature + (1 - profile.idleTemperature) * setting;

  return ambientKelvin + (params.dryTemperatureKelvin - ambientKelvin) * share;
};

/**
 * How many half-widths out the field may reach, the eddies and meander included.
 * @param params The engine
 * @returns The multiplier, a little over PLUME_FIELD_EXTENT
 * @example
 * ```tsx
 * import { plumeExtent } from "@aeronautic/afterburner/physics";
 * import type { AfterburnerParams } from "@aeronautic/afterburner";
 *
 * declare const params: AfterburnerParams;
 *
 * const result = plumeExtent(params);
 *
 * console.log(result);
 * ```
 */
export const plumeExtent = (params: AfterburnerParams): number =>
  (PLUME_FIELD_EXTENT +
    PLUME_EDDY_REACH * Math.max(params.turbulence, 0) +
    Math.max(params.meander, 0)) *
  1.05;

/**
 * The jet's half-width at one station: where its excess temperature is half
 * what it is on the axis.
 *
 * The mixing layer grows linearly, slowly while it is compressible and the
 * core is intact and at the incompressible rate once it has closed. Piecewise
 * linear and convex, so a straight line from end to end bounds it.
 * @param xMeters Metres downstream of the exit plane
 * @param state The jet
 * @returns The half-width, in metres
 * @example
 * ```tsx
 * import { type JetState, jetHalfWidth } from "@aeronautic/afterburner/physics";
 *
 * declare const state: JetState;
 *
 * const result = jetHalfWidth(4, state);
 *
 * console.log(result);
 * ```
 */
export const jetHalfWidth = (xMeters: number, state: JetState): number => {
  const x = Math.max(xMeters, 0);

  return (
    state.radiusMeters +
    state.spreadNear * Math.min(x, state.coreLengthMeters) +
    state.spreadFar * Math.max(x - state.coreLengthMeters, 0)
  );
};

/**
 * The centreline excess temperature, as a share of the exit's.
 *
 * One inside the potential core, x_c / x far beyond it, joined smoothly.
 * @param xMeters Metres downstream of the exit plane
 * @param state The jet
 * @returns 0 to 1
 * @example
 * ```tsx
 * import { type JetState, jetCentreline } from "@aeronautic/afterburner/physics";
 *
 * declare const state: JetState;
 *
 * const result = jetCentreline(4, state);
 *
 * console.log(result);
 * ```
 */
export const jetCentreline = (xMeters: number, state: JetState): number => {
  const ratio = Math.max(xMeters, 0) / Math.max(state.coreLengthMeters, 1e-6);

  return (1 + ratio ** 4) ** -0.25;
};

export { clampThrottle } from "@aeronautic/core";
