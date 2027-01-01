/**
 * What a captured aircraft's tables hold for each Mach number and angle of
 * attack, in the file's order: `Channel` in crates/flight-data says what each
 * is. Each is over the dynamic pressure, in the body's axes.
 * @internal
 */
export const CHANNEL = {
  up: 0,
  aft: 1,
  noseUp: 2,
  slipRight: 3,
  slipNoseLeft: 4,
  slipWingUp: 5,
  pitchRateUp: 6,
  pitchRateNoseUp: 7,
  yawRateRight: 8,
  yawRateNoseLeft: 9,
  yawRateWingUp: 10,
  rollRateRight: 11,
  rollRateNoseLeft: 12,
  rollRateWingUp: 13,
  pullUp: 14,
  pullNoseUp: 15,
  pullAft: 16,
  rollRight: 17,
  rollNoseLeft: 18,
  rollWingUp: 19,
  yawRight: 20,
  yawNoseLeft: 21,
  yawWingUp: 22,
  yawAft: 23,
  flapsUp: 24,
  flapsAft: 25,
  flapsNoseUp: 26,
  leadingUp: 27,
  leadingAft: 28,
  leadingNoseUp: 29,
  leadingSquareUp: 30,
  leadingSquareAft: 31,
  leadingSquareNoseUp: 32,
} as const;

/** @internal */
export const CHANNEL_COUNT = 33;
