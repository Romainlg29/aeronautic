import type { Flight } from "../Flight";
import type { LiftTable } from "../liftTable";
import { degreesToRadians } from "../units";

/** What shakes the camera, and what holds it. The flight gives the rest. */
export type CameraShakeSettings = {
  /**
   * How rough the air is: the root mean square of its gusts, in metres per
   * second. Near the ground a tenth of the wind at 6 m, so 0.8 in light
   * turbulence, 1.5 in moderate, 2.3 in severe. A flight that is told its own
   * gusts, as `@aeronautic/flight-model` does, shakes by those instead
   */
  gustMetersPerSecond?: number;

  /** The aircraft's mass over its wing's area: the lighter, the rougher */
  wingLoadingKilogramsPerSquareMeter?: number;

  /**
   * What it lifts, captured ahead of time by the `flight-capture` command: from
   * `capturedLift` in `@aeronautic/flight-model`. With `massKilograms` it takes
   * the place of the wing loading. Null by default
   */
  lift?: LiftTable | null;

  /** What the aircraft weighs. Read only with `lift` */
  massKilograms?: number;

  /** The angle of attack where the wing's flow starts to break up and shake it */
  buffetOnsetRadians?: number;

  /**
   * How hard a wing past its onset shakes, as a share of what it lifts: 0.06
   * is a root mean square of 0.06 g in level flight, 0.3 g in a 5 g pull
   */
  buffetRatio?: number;

  /** What the buffet shakes at: the wing's first bending mode */
  buffetHertz?: number;

  /**
   * What the camera rocks at on what holds it. A seated pilot by default; a
   * stiffer mount shakes less. Up to 60
   */
  mountHertz?: number;

  /** How soon that dies out: 0 rings on, 1 stops without a swing */
  mountDampingRatio?: number;

  /** From the lens to the point it turns about: the shorter, the more it turns */
  leverMeters?: number;

  /**
   * How much of the shake is shown: 1 as worked out, 0 none. Turn it down for
   * those who ask for less motion
   */
  strength?: number;

  /** How fast it shakes. 1 by default, real time, and 0 holds it as it is */
  timeScale?: number;
};

/** What a `CameraShake` is made with. */
export type CameraShakeOptions = CameraShakeSettings & {
  /** The flight that shakes it. Without one, only `jolt` does */
  flight?: Flight | null;

  /** Another seed shakes otherwise; the same one, the same. Read once */
  seed?: number;
};

// Where each comes from: docs/design/core.md, "The camera's shake"

/**
 * A fighter in light turbulence, seen from its seat.
 * @returns Fresh settings
 * @internal
 */
export const defaultCameraShakeSettings =
  (): Required<CameraShakeSettings> => ({
    gustMetersPerSecond: 0.8,
    wingLoadingKilogramsPerSquareMeter: 400,
    lift: null,
    massKilograms: 20_000,
    buffetOnsetRadians: degreesToRadians(10),
    buffetRatio: 0.06,
    buffetHertz: 10,
    mountHertz: 4.9,
    mountDampingRatio: 0.44,
    leverMeters: 0.3,
    strength: 1,
    timeScale: 1,
  });
