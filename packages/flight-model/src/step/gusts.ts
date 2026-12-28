import { GustNoise, gustSeconds, NormalRandom } from "@aeronautic/core";
import { clamp } from "../regime";
import { flow } from "./flow";

// The rough air an aircraft flies through
// See docs/design/flight-model.md

/** Up to here the ground flattens the gusts, metres: 1000 ft */
const FREE_METERS = 305;

/** What `gustSeconds` reads, written once a step */
const passing = { airspeedMetersPerSecond: 0, altitudeMeters: 0 };

/**
 * One aircraft's gusts: MIL-F-8785C's, along each of its axes.
 * @internal
 */
export class Gusts {
  /** In the body's axes, metres a second: right, up and aft */
  readonly velocity = new Float64Array(3);

  protected readonly _random: NormalRandom;
  protected readonly _right = new GustNoise();
  protected readonly _up = new GustNoise();
  protected readonly _aft = new GustNoise();

  constructor(seed: number) {
    this._random = new NormalRandom(seed);
  }

  /**
   * Blow on by a step, into the air past the aircraft.
   * @param gustMetersPerSecond The root mean square of those up and down
   * @param heightMeters How high it is above the ground
   * @param deltaSeconds How long the step is
   * @hot
   */
  step(
    gustMetersPerSecond: number,
    heightMeters: number,
    deltaSeconds: number,
  ) {
    const { velocity, _random: random } = this;

    if (gustMetersPerSecond <= 0) {
      velocity.fill(0);

      return;
    }

    passing.airspeedMetersPerSecond = flow.airspeedMetersPerSecond;
    passing.altitudeMeters = heightMeters;

    const lasting = gustSeconds(passing);
    const share = clamp(heightMeters / FREE_METERS, 0, 1);
    const level = gustMetersPerSecond / (0.177 + 0.823 * share) ** 0.4;

    this._right.step(random, deltaSeconds, lasting);
    this._up.step(random, deltaSeconds, lasting);
    this._aft.step(random, deltaSeconds, lasting);
    velocity[0] = level * this._right.value;
    velocity[1] = gustMetersPerSecond * this._up.value;
    velocity[2] = level * this._aft.value;
  }
}
