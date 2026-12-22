import { AtmosphereParameters } from "@takram/three-atmosphere/webgpu";
import { BLACKBODY_CANDELAS_PER_SQUARE_METER } from "./skies";

/** Takram's defaults, the same as an `AtmosphereContext` makes for itself. */
export const PARAMETERS = new AtmosphereParameters();

/**
 * One cd/m² in the atmosphere's units, about 1 / 75 700: what the exposure of
 * an effect in cd/m² is under it.
 */
export const LUMINANCE_SCALE = PARAMETERS.luminanceScale;

/** A plume's exposure in the atmosphere's units, about 6.3. */
export const PLUME_EXPOSURE =
  BLACKBODY_CANDELAS_PER_SQUARE_METER * LUMINANCE_SCALE;

/**
 * An incident meter's constant for a hemispherical receptor, in lux at ISO
 * 100. ISO 2720 gives 320 to 540.
 */
const INCIDENT_METER_LUX = 330;
const ISO = 100;

/**
 * How far over a metered exposure the brightest unclipped luminance sits:
 * Lagarde and de Rousiers, "Moving Frostbite to PBR", 2014.
 */
const SATURATION = 1.2;

/** Sunny sixteen: the exposure before the meter has read the sky. */
export const START_EV100 = 15;

/** What an incident meter reads for an illuminance, in EV at ISO 100. */
export const meteredEv100 = (lux: number) =>
  Math.log2((lux * ISO) / INCIDENT_METER_LUX);

/** What to multiply the frame by before the tone curve, for a metered EV. */
export const exposureAt = (ev100: number) =>
  1 / (SATURATION * 2 ** ev100 * LUMINANCE_SCALE);
