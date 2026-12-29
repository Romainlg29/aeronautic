import {
  STANDARD_GRAVITY,
  speedOfSound,
  standardAtmosphere,
  type FlightValues,
} from "@aeronautic/core";
import { Vector3 } from "three";
import type { Movement } from "../Movement";
import { PATH_SAMPLES, type SoundSource } from "../path/SoundPath";
import {
  resolveAirframe,
  type EngineSoundBoomOptions,
  type HeardBoom,
} from "./boomOptions";
import type { BoomShape } from "./boomShape";
import { boomSampleRate, createBoomWave } from "./boomWave";
import { shapedBoom, type ShapedBoom } from "./sonicBoom";

// A boom comes once and in one frame, and code that never ran takes ten times
// as long. So the first aircraft to have one works one out as it is mounted
let isRehearsed = false;

const rehearse = (shape: BoomShape) => {
  if (isRehearsed) return;

  isRehearsed = true;

  const boom = shapedBoom(shape, {
    mach: 1.5,
    pressurePascals: 30_000,
    soundMetersPerSecond: 300,
    heardPressurePascals: 101_325,
    missMeters: 3000,
    liftNewtons: 0,
    directionRadians: 0,
  });

  createBoomWave(boom, boomSampleRate(boom, Infinity));
};

/** A boom with its wave, and how long ago it left. @internal */
export type ArrivedBoom = HeardBoom & ShapedBoom;

/**
 * An aircraft's sonic boom, worked out as its shock reaches the listener.
 * @internal
 */
export class MountedBoom {
  readonly airframe: ReturnType<typeof resolveAirframe>;
  onBoom: EngineSoundBoomOptions["onBoom"];

  /** Where it is heard from, from the listener */
  readonly heard = new Vector3();

  protected readonly _worldUp: Vector3;
  protected readonly _down = new Vector3();

  /** The load factor at each of the path's samples */
  protected readonly _loadFactors = new Float32Array(PATH_SAMPLES);

  constructor(options: EngineSoundBoomOptions, loadFactor: number) {
    this.airframe = resolveAirframe(options);
    this.onBoom = options.onBoom;
    this._worldUp = new Vector3()
      .fromArray(options.worldUp ?? [0, 1, 0])
      .normalize();
    // It has pulled as it does now for as long as the aircraft has flown
    this._loadFactors.fill(loadFactor);
    rehearse(this.airframe.shape);
  }

  /**
   * Keep the load factor beside a sample of the path.
   * @hot
   */
  record(slot: number, loadFactor: number) {
    this._loadFactors[slot] = loadFactor;
  }

  /**
   * Work out the shock that has just reached the listener.
   * @param movement Where the two are, and where the shock came from
   * @param values The flight
   * @returns The boom, or null when the air bent it away from the listener
   */
  arrive(
    { front, frontDelaySeconds, ears }: Movement,
    values: Readonly<FlightValues>,
  ): ArrivedBoom | null {
    const { soundMetersPerSecond, pressurePascals } = values;
    const meters = this.heard.subVectors(front.position, ears).length();
    const above = this.heard.dot(this._worldUp);
    const air = standardAtmosphere(values.altitudeMeters - above);
    const heardSound = speedOfSound(
      air.temperatureKelvin + values.temperatureOffsetKelvin,
    );

    // Warmer air below bends sound back up. By Snell's law a ray gets through
    // while its way along the ground stays under one
    const along = Math.sqrt(
      Math.max(1 - (above / Math.max(meters, 1e-6)) ** 2, 0),
    );

    if (above > 0 && (along * heardSound) / soundMetersPerSecond > 1) {
      return null;
    }

    const mach = front.velocity.length() / soundMetersPerSecond;
    const below = this.below(front);

    return {
      ...shapedBoom(this.airframe.shape, {
        mach,
        pressurePascals,
        soundMetersPerSecond,
        heardPressurePascals: air.pressurePascals,
        // The ray leaves at right angles to the cone
        missMeters: meters * Math.sqrt(Math.max(1 - 1 / mach ** 2, 0)),
        liftNewtons:
          this.airframe.massKilograms *
          STANDARD_GRAVITY *
          this._loadFactors[front.slot] *
          below,
        directionRadians: Math.acos(Math.min(Math.max(below, -1), 1)),
      }),
      delaySeconds: frontDelaySeconds,
    };
  }

  /**
   * How far below the aircraft the listener is, across the line flown: 1 right
   * below it, 0 beside it, -1 above.
   */
  protected below({ velocity, attitude }: SoundSource): number {
    const { heard, _down: down } = this;
    const speed = velocity.length();

    // The canonical frame's y is up. Lift is square to the way it flies
    down.set(0, -1, 0).applyQuaternion(attitude);

    const side = heard.dot(velocity) / speed;
    const miss = Math.sqrt(Math.max(heard.lengthSq() - side * side, 1e-6));

    return -(heard.dot(down) - (side * down.dot(velocity)) / speed) / miss;
  }
}
