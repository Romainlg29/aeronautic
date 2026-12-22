import {
  velocityThroughAir,
  attitudeBetween,
  flightSteps,
} from "@aeronautic/core";
import { Vector3, Quaternion } from "three";
import { createLaidTrails, type LaidTrails } from "./laidTrails";
import { layAlongPath, laySteady, type Sample } from "./pathWalk";
import { type Wake } from "./wake";

// The most frames of history kept: minutes at any frame rate
const MAX_SAMPLES = 8192;

// A gap longer than this, a tab in the background, and the history starts
// again rather than drawing the gap as a straight line
const MAX_GAP_SECONDS = 2;

/**
 * How the aircraft flies, the same for every sample of one frame.
 */
export type TrailFlight = {
  /** True airspeed, m/s */
  speedMetersPerSecond: number;

  /** The free stream's direction in the canonical frame: aft, up, left */
  cosAlpha: number;
  sinAlpha: number;
  flowZ: number;

  /** Its wake: where the exhaust is carried */
  wake: Wake;

  /** Fuel per metre each engine burns, kilograms */
  fuelPerMeterKilograms: number;
};

/**
 * One point of a trail.
 */
export type TrailPoint = {
  /** Where, in the canonical frame now */
  x: number;
  y: number;
  z: number;

  /**
   * The fuel per metre its exhaust was left with, kilograms: what the ice in
   * it scales with
   */
  fuelPerMeterKilograms: number;

  /**
   * Which way the trail runs back through the air there, older, in the
   * canonical frame now: the way the aircraft flew when it left it
   */
  backX: number;
  backY: number;
  backZ: number;

  /** How fast it was left, metres of trail to a second of age */
  speedMetersPerSecond: number;
};

/**
 * The aircraft's path through the air, by time.
 * @example
 * ```tsx
 * import { type TrailFlight, TrailHistory } from "@aeronautic/contrails/physics";
 * import { Quaternion } from "three";
 *
 * declare const flight: TrailFlight;
 *
 * const history = new TrailHistory();
 *
 * history.advance(1 / 60, new Quaternion(), flight, 120);
 * ```
 */
export class TrailHistory {
  protected _samples: Sample[] = [];
  protected readonly _position = new Vector3();
  protected _time = 0;

  /** Forget everything: the next frame starts a new trail */
  reset() {
    this._samples = [];
    this._time = 0;
    this._position.set(0, 0, 0);
  }

  /** Its clock, seconds: when the exhaust being left now is left */
  get timeSeconds(): number {
    return this._time;
  }

  /** How the canonical frame is turned in the air now */
  get attitude(): Readonly<Quaternion> {
    const samples = this._samples;

    return samples.length > 0 ? samples.at(-1)!.attitude : identity;
  }

  /** How many seconds of flight it holds */
  get spanSeconds(): number {
    const samples = this._samples;

    return samples.length > 1 ? samples.at(-1)!.time - samples[0].time : 0;
  }

  /**
   * Fly one frame.
   * @param deltaSeconds How long the frame was, in seconds
   * @param attitude How the canonical frame is turned in the world now
   * @param flight How it flies
   * @param keepSeconds How many seconds of trail to keep
   */
  advance(
    deltaSeconds: number,
    attitude: Quaternion,
    flight: TrailFlight,
    keepSeconds: number,
  ) {
    if (deltaSeconds > MAX_GAP_SECONDS) {
      this.reset();
    }

    const previous = this._samples.at(-1);
    const stepSeconds = Math.max(deltaSeconds, 0);

    if (previous && stepSeconds <= 0) {
      previous.attitude.copy(attitude);
      previous.flight = flight;

      return;
    }

    const steps = previous ? flightSteps(stepSeconds) : 1;

    for (let step = 1; step <= steps; step++) {
      const turned = attitudeBetween(
        previous?.attitude,
        attitude,
        step / steps,
        scratchTurned,
      );

      const velocity = velocityThroughAir(flight, turned, scratchVector);

      if (previous) {
        this._position.addScaledVector(velocity, stepSeconds / steps);
        this._time += stepSeconds / steps;
      }

      this._samples.push({
        time: this._time,
        position: this._position.clone(),
        attitude: turned.clone(),
        flight,
      });
    }

    // Older than the trail is long, but one, so the end always has a sample
    // behind it to lay from
    while (
      this._samples.length > 2 &&
      (this._time - this._samples[1].time > keepSeconds ||
        this._samples.length > MAX_SAMPLES)
    ) {
      this._samples.shift();
    }
  }

  /**
   * Lay one engine's trail back along the history, in the canonical frame
   * now. Past what the history covers it carries on straight, as the oldest
   * sample flew.
   * @param engine The exhaust's position in the canonical frame
   * @param ages The ages to lay points at, youngest first: each is laid
   *   where the exhaust of that age is, whatever the others are
   * @param fallback How it flies, if there is no history yet
   * @param target One point per age
   */
  lay(
    engine: readonly [number, number, number],
    ages: Float64Array,
    fallback: TrailFlight,
    target: TrailPoint[],
  ) {
    const laid = createLaidTrails(1, ages.length);

    this.layAll([engine], ages, fallback, laid);

    const [centres] = laid.centres;

    for (let index = 0; index < ages.length; index++) {
      const point = target[index];

      point.x = centres[index * 3];
      point.y = centres[index * 3 + 1];
      point.z = centres[index * 3 + 2];
      point.fuelPerMeterKilograms = laid.fuelPerMeterKilograms[index];
      point.backX = laid.back[index * 3];
      point.backY = laid.back[index * 3 + 1];
      point.backZ = laid.back[index * 3 + 2];
      point.speedMetersPerSecond = laid.speedMetersPerSecond[index];
    }
  }

  /**
   * Lay every engine's trail at once, as `lay` does each. The engines share
   * the path flown, so where the aircraft was at each age is worked out once.
   * @param engines The exhausts' positions in the canonical frame
   * @param ages The ages to lay points at, youngest first
   * @param fallback How it flies, if there is no history yet
   * @param target Where to write them, from `createLaidTrails`
   */
  layAll(
    engines: readonly (readonly [number, number, number])[],
    ages: Float64Array,
    fallback: TrailFlight,
    target: LaidTrails,
  ) {
    if (this._samples.length === 0) laySteady(fallback, engines, ages, target);
    else layAlongPath(this._samples, engines, ages, target);
  }
}

const identity = new Quaternion();

const scratchVector = new Vector3();

const scratchTurned = new Quaternion();
