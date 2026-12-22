const EARTH_RADIUS_METERS = 6_371_000;

/** The highest the examples fly. */
const CEILING_METERS = 13_000;

/**
 * The camera sees to the horizon from there, √(2 R h), some 410 km, so a trail
 * kilometres long is never cut off. The near plane sets the depth's precision.
 */
export const CAMERA_FAR_METERS = Math.sqrt(
  2 * EARTH_RADIUS_METERS * CEILING_METERS,
);
