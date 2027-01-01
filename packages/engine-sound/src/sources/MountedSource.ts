import type { FlightValues } from "@aeronautic/core";
import { Object3D, Quaternion, Vector3 } from "three";
import type { Movement } from "../Movement";
import { absorptionCutoff } from "../noise/absorption";
import type { SourceVoice } from "../voice/SourceVoice";

// What an engine and turning blades share: where they are on the aircraft, and
// how they are heard from there. See docs/design/engine-sound.md

const LEAST_DOPPLER = 0.25;
const MOST_DOPPLER = 4;

const scratchPlace = new Vector3();
const scratchTurn = new Quaternion();

/**
 * Decibels as a power, over the threshold of hearing's.
 * @hot
 * @internal
 */
export const powerOf = (decibels: number): number => 10 ** (decibels / 10);

/**
 * Decibels as a gain.
 * @hot
 * @internal
 */
export const gainOf = (decibels: number): number => 10 ** (decibels / 20);

/** Where a source is: a node, or a position in the aircraft's object's frame. */
export type SourcePlace = Object3D | readonly [number, number, number];

/**
 * One thing of an aircraft that sounds.
 * @internal
 */
export abstract class MountedSource {
  readonly at: SourcePlace;

  /** Which of the aircraft's sources it is */
  readonly place: number;

  /** Where it is from the aircraft, in its canonical frame */
  readonly offset = new Vector3();

  // As heard now
  /** Where it is heard from, from the listener */
  readonly heard = new Vector3();
  doppler = 1;
  cutoffHertz = 20_000;
  /** What its distance takes from every level, decibels */
  spreadDecibels = 0;

  abstract readonly voice: SourceVoice | null;

  constructor(at: SourcePlace, place: number) {
    this.at = at;
    this.place = place;
  }

  /** Keep how it runs beside a sample of the path. @hot */
  abstract record(slot: number, values: Readonly<FlightValues>): void;

  /** Run as at one of the path's samples all along it */
  abstract fillFrom(slot: number): void;

  /** Take its place in the audio graph */
  abstract createVoice(output: AudioNode): void;

  /**
   * Work out what it sounds like at the listener, as it was when the sound
   * left it.
   * @returns Its power there, over the threshold of hearing's
   * @hot
   */
  abstract listen(movement: Movement, values: Readonly<FlightValues>): number;

  /**
   * Play what was worked out.
   * @param playedDecibels What every level is moved by, to full scale's
   * @hot
   */
  abstract play(playedDecibels: number): void;

  /** Leave the audio graph */
  abstract dropVoice(): void;

  /** @hot */
  worldPosition(object: Object3D, target: Vector3): Vector3 {
    const { at } = this;

    return at instanceof Object3D
      ? target.setFromMatrixPosition(at.matrixWorld)
      : target.fromArray(at).applyMatrix4(object.matrixWorld);
  }

  /**
   * See where it is on the aircraft now.
   * @param object The aircraft
   * @param attitude How its canonical frame is turned in the world
   * @hot
   */
  placeOn(object: Object3D, attitude: Quaternion) {
    this.worldPosition(object, this.offset)
      .sub(scratchPlace.setFromMatrixPosition(object.matrixWorld))
      .applyQuaternion(scratchTurn.copy(attitude).invert());
  }

  /**
   * See where it is heard from, and what the way there does to it.
   * @param movement Where the two are
   * @param values The air
   * @param aftMeters How far behind it the sound is made
   * @param nearestMeters It is never heard from nearer than this
   * @returns How far it is
   * @hot
   */
  protected hearFrom(
    { source, ears, earsVelocity }: Movement,
    values: Readonly<FlightValues>,
    aftMeters: number,
    nearestMeters: number,
  ): number {
    const { heard } = this;

    // The canonical frame's x runs aft
    heard.copy(this.offset);
    heard.x += aftMeters;
    heard.applyQuaternion(source.attitude).add(source.position).sub(ears);

    const meters = Math.max(heard.length(), nearestMeters);
    const speed = values.soundMetersPerSecond;
    const approach = -source.velocity.dot(heard) / (meters * speed);
    const retreat = -earsVelocity.dot(heard) / (meters * speed);

    this.doppler = Math.min(
      Math.max((1 - retreat) / Math.max(1 - approach, 1e-3), LEAST_DOPPLER),
      MOST_DOPPLER,
    );
    this.cutoffHertz = absorptionCutoff(values, meters);
    this.spreadDecibels = 20 * Math.log10(meters);

    return meters;
  }
}
