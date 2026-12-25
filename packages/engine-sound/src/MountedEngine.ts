import type { FlightValues } from "@aeronautic/core";
import { Object3D, Vector3 } from "three";
import { resolveEngineSound, type EngineSoundParams } from "./engine";
import type {
  EngineSoundNozzleOptions,
  EngineThrottle,
} from "./engineSoundOptions";
import { createEngineRun } from "./exhaust";
import { createFanNoise } from "./noise/fanNoise";
import { createJetNoise } from "./noise/jetNoise";
import { PATH_SAMPLES } from "./path/SoundPath";
import type { EngineVoice } from "./voice/EngineVoice";

/** What a shut-down engine's throttle is kept as. */
const SHUT_DOWN = -1;

const flightThrottle = (values: Readonly<FlightValues>) => values.throttle;

/**
 * One engine of an `EngineSound`, with all it needs to be worked out in a
 * frame.
 * @internal
 */
export class MountedEngine {
  readonly params: EngineSoundParams;
  readonly at: EngineSoundNozzleOptions["at"];
  readonly place: number;

  on: boolean;
  throttle: EngineThrottle;
  voice: EngineVoice | null = null;

  /** Where the nozzle is from the aircraft, in its canonical frame */
  readonly offset = new Vector3();

  readonly run = createEngineRun();
  readonly jet = createJetNoise();
  readonly fan = createFanNoise();

  // As heard now
  /** Where it is heard from, from the listener */
  readonly heard = new Vector3();
  doppler = 1;
  cutoffHertz = 20_000;
  /** What its distance takes from every level, decibels */
  spreadDecibels = 0;

  /** The throttle at each of the path's samples */
  protected readonly _throttles = new Float32Array(PATH_SAMPLES);

  constructor(options: EngineSoundNozzleOptions, place: number) {
    this.params = resolveEngineSound(options, options.preset);
    this.at = options.at;
    this.place = place;
    this.on = options.on ?? true;
    this.throttle = options.throttle ?? flightThrottle;
  }

  /**
   * Keep the throttle beside a sample of the path.
   * @param slot Which sample
   * @param values The flight
   * @hot
   */
  record(slot: number, values: Readonly<FlightValues>) {
    const { throttle } = this;
    const asked = typeof throttle === "number" ? throttle : throttle(values);

    this._throttles[slot] = this.on ? Math.max(asked, 0) : SHUT_DOWN;
  }

  /** @hot */
  throttleAt(slot: number): number {
    return this._throttles[slot];
  }

  /** Forget the throttles: the whole path was flown at this one */
  fill(throttle: number) {
    this._throttles.fill(throttle);
  }

  /** @hot */
  worldPosition(object: Object3D, target: Vector3): Vector3 {
    const { at } = this;

    return at instanceof Object3D
      ? target.setFromMatrixPosition(at.matrixWorld)
      : target.fromArray(at).applyMatrix4(object.matrixWorld);
  }
}
