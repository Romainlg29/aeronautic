// The anti-collision lights' flashes, and how bright the eye finds them
// See docs/design/lights.md

/**
 * The Blondel–Rey constant: how long, in seconds, the eye adds light up
 */
export const BLONDEL_REY_SECONDS = 0.2;

/**
 * A flash's shape over time.
 *
 * `rectangular` is an LED's: on at its peak for `durationSeconds`, then off.
 * `exponential` is a flash tube's: at its peak at once, and dying away with
 * `durationSeconds` its time constant.
 */
export type PulseShape = "rectangular" | "exponential";

/**
 * One flash.
 */
export type Pulse = {
  shape: PulseShape;

  /** An LED's on time, or a flash tube's time constant, in seconds */
  durationSeconds: number;
};

/**
 * A flash's intensity at a time, as a share of its peak.
 * @param pulse The flash
 * @param timeSeconds Seconds since it began
 * @returns 0 to 1
 * @example
 * ```tsx
 * import { type Pulse, pulseAt } from "@aeronautic/lights/physics";
 *
 * declare const pulse: Pulse;
 *
 * const result = pulseAt(pulse, 0.01);
 *
 * console.log(result);
 * ```
 */
export const pulseAt = (pulse: Pulse, timeSeconds: number): number => {
  if (timeSeconds < 0) return 0;

  const duration = Math.max(pulse.durationSeconds, 1e-9);

  return pulse.shape === "rectangular"
    ? timeSeconds < duration
      ? 1
      : 0
    : Math.exp(-timeSeconds / duration);
};

/**
 * A flash's light between two times since it began, as candela seconds
 * over its peak.
 * @param pulse The flash
 * @param fromSeconds From
 * @param toSeconds To
 * @returns ∫ I dt / I_peak, seconds
 * @example
 * ```tsx
 * import { type Pulse, pulseEnergy } from "@aeronautic/lights/physics";
 *
 * declare const pulse: Pulse;
 *
 * const result = pulseEnergy(pulse, 0, 0.1);
 *
 * console.log(result);
 * ```
 */
export const pulseEnergy = (
  pulse: Pulse,
  fromSeconds: number,
  toSeconds: number,
): number => {
  const duration = Math.max(pulse.durationSeconds, 1e-9);
  const from = Math.max(fromSeconds, 0);
  const to = Math.max(toSeconds, 0);

  if (to <= from) return 0;

  return pulse.shape === "rectangular"
    ? Math.max(Math.min(to, duration) - from, 0)
    : duration * (Math.exp(-from / duration) - Math.exp(-to / duration));
};

/**
 * Where the eye's integration of a flash ends, at its best: the time t₂,
 * from the flash's start, at which its intensity has fallen to Ie.
 * @param pulse The flash
 * @returns Seconds since it began
 * @example
 * ```tsx
 * import { type Pulse, blondelReyWindow } from "@aeronautic/lights/physics";
 *
 * declare const pulse: Pulse;
 *
 * const result = blondelReyWindow(pulse);
 *
 * console.log(result);
 * ```
 */
export const blondelReyWindow = (pulse: Pulse): number => {
  const duration = Math.max(pulse.durationSeconds, 1e-9);

  if (pulse.shape === "rectangular") return duration;

  // With I = e^(-t/τ) and t₂ = uτ, I(t₂) = Ie reads
  // e^(-u) (0.2 + τu + τ) = τ, solved for u by Newton's method from
  // u = ln((0.2 + τ) / τ), just below the answer
  const tau = duration;
  let exponent = Math.max(Math.log((BLONDEL_REY_SECONDS + tau) / tau), 1e-6);

  for (let step = 0; step < 32; step++) {
    const decay = Math.exp(-exponent);
    const residual = decay * (BLONDEL_REY_SECONDS + tau * exponent + tau) - tau;
    const df = decay * (tau - (BLONDEL_REY_SECONDS + tau * exponent + tau));
    const next = exponent - residual / df;

    if (!Number.isFinite(next) || Math.abs(next - exponent) < 1e-12) break;

    exponent = Math.max(next, 0);
  }

  return exponent * tau;
};

/**
 * A flash's effective intensity, as a share of its peak, at its best.
 * @param pulse The flash
 * @returns Ie / I_peak
 * @example
 * ```tsx
 * import { type Pulse, effectiveRatio } from "@aeronautic/lights/physics";
 *
 * declare const pulse: Pulse;
 *
 * const result = effectiveRatio(pulse);
 *
 * console.log(result);
 * ```
 */
export const effectiveRatio = (pulse: Pulse): number => {
  const t2 = blondelReyWindow(pulse);

  return pulseEnergy(pulse, 0, t2) / (BLONDEL_REY_SECONDS + t2);
};

/**
 * The peak a flash needs for an effective intensity.
 * @param pulse The flash
 * @param effectiveCandelas Its effective intensity, candela
 * @returns Its peak, candela
 * @example
 * ```tsx
 * import { type Pulse, peakIntensity, ANTICOLLISION_CANDELAS } from "@aeronautic/lights/physics";
 *
 * declare const pulse: Pulse;
 *
 * const result = peakIntensity(pulse, ANTICOLLISION_CANDELAS);
 *
 * console.log(result);
 * ```
 */
export const peakIntensity = (
  pulse: Pulse,
  effectiveCandelas: number,
): number => effectiveCandelas / effectiveRatio(pulse);

/**
 * How long the eye sees a flash as its effective intensity: 0.2 s, and the
 * part of the flash it integrates over. Ie for this long carries the
 * flash's whole light.
 * @param pulse The flash
 * @returns Seconds
 * @example
 * ```tsx
 * import { type Pulse, perceivedDuration } from "@aeronautic/lights/physics";
 *
 * declare const pulse: Pulse;
 *
 * const result = perceivedDuration(pulse);
 *
 * console.log(result);
 * ```
 */
export const perceivedDuration = (pulse: Pulse): number =>
  pulseEnergy(pulse, 0, Infinity) / effectiveRatio(pulse);

/**
 * How bright a flashing light looks at a moment: one while the eye sees the
 * flash, for `perceivedDuration` from each one's start.
 * @param pulse The flash
 * @param periodSeconds Seconds between flashes
 * @param timeSeconds Seconds since the first flash began
 * @returns A share of the effective intensity: 1 or 0
 * @hot
 * @example
 * ```tsx
 * import { type Pulse, flashSeen } from "@aeronautic/lights/physics";
 *
 * declare const pulse: Pulse;
 *
 * const result = flashSeen(pulse, 1, 0.01);
 *
 * console.log(result);
 * ```
 */
export const flashSeen = (
  pulse: Pulse,
  periodSeconds: number,
  timeSeconds: number,
): number => {
  const period = Math.max(periodSeconds, 1e-3);
  const since = timeSeconds - period * Math.floor(timeSeconds / period);

  return since < perceivedDuration(pulse) ? 1 : 0;
};

/**
 * How bright a flashing light is on film: the flash's light that falls within
 * the frame's exposure, over that exposure. A flash tube's 0.2 ms burst is
 * one frame very bright.
 * @param pulse The flash
 * @param periodSeconds Seconds between flashes
 * @param timeSeconds Seconds since the first flash began
 * @param exposureSeconds The frame's exposure, ending now, seconds
 * @returns A share of the effective intensity
 * @hot
 * @example
 * ```tsx
 * import { type Pulse, flashFilmed } from "@aeronautic/lights/physics";
 *
 * declare const pulse: Pulse;
 *
 * const result = flashFilmed(pulse, 1, 0.01, 1 / 60);
 *
 * console.log(result);
 * ```
 */
export const flashFilmed = (
  pulse: Pulse,
  periodSeconds: number,
  timeSeconds: number,
  exposureSeconds = 1 / 60,
): number => {
  const period = Math.max(periodSeconds, 1e-3);
  const exposure = Math.max(exposureSeconds, 1e-6);
  const from = timeSeconds - exposure;
  let light = 0;

  // Every flash that began within a pulse of the exposure
  for (
    let start = period * Math.floor(from / period);
    start <= timeSeconds;
    start += period
  ) {
    light += pulseEnergy(pulse, from - start, timeSeconds - start);
  }

  return light / exposure / effectiveRatio(pulse);
};

/**
 * The anti-collision lights' minimum effective intensities above and below
 * the horizontal plane, as a share of 400 cd (25.1401): 400 cd to 5°, 240 to
 * 10°, 80 to 20°, 40 to 30° and 20 to 75°. Joined at each band's far edge at
 * its own minimum, as the position lights' are, and held past 75°, where the
 * rule asks nothing and the airframe hides the light anyway.
 */
export const ANTICOLLISION_VERTICAL: readonly (readonly [number, number])[] = [
  [0, 1],
  [5, 1],
  [10, 0.6],
  [20, 0.2],
  [30, 0.1],
  [75, 0.05],
];

/**
 * The anti-collision lights' least effective intensity, candela (25.1401)
 */
export const ANTICOLLISION_CANDELAS = 400;

/**
 * The flashes a minute the rule allows, at least and at most (25.1401)
 */
export const ANTICOLLISION_RATE = [40, 100] as const;
