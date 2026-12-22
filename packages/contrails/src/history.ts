import { Quaternion, Vector3 } from "three";
import {
  capture_time,
  exhaust_core,
  exhaust_offset,
  unwrapped_share,
  wake_descent,
  type Wake,
} from "./wake";

// Where each engine's exhaust is, laid in the air the aircraft flew through
//
// The exhaust is left in the air and stays there, sinking with the wake and
// spreading, while the aircraft flies on. So a trail is the engine's own path
// through the air: straight in level flight, a curve in a turn. The air, not
// the world, is what it is laid in: the path is the aircraft's attitude every
// frame and its airspeed along its flight path, integrated, so a model held
// still in a showcase trails the same as one flown through a game's world
//
// Unlike a tip vortex, a contrail is told by its age: how far it has mixed,
// how far it has sunk. So the history is kept by time, and each frame every
// puff is laid back along it at its own age, exactly where the exhaust of
// that age is, and handed to the shader in the aircraft's frame now

// The youngest age a point after the first is laid at, seconds: the first
// is at the engine itself
export const TRAIL_MIN_AGE_S = 0.02;

// The most frames of history kept: minutes at any frame rate
const MAX_SAMPLES = 8192;

// A gap longer than this, a tab in the background, and the history starts
// again rather than drawing the gap as a straight line
const MAX_GAP_S = 2;

// The longest one sample of history may stand for. A slow frame is split
// into steps this long, the attitude turned evenly from the frame before
const MAX_STEP_S = 1 / 30;

// Near the engine the plume changes by the e-fold of its age: its width
// grows as a power of it, so the points follow it evenly in ln(1 + t / t₀),
// at least this many to each e-fold, each a quarter older than the last. t₀
// is the age it forms at: before it there is nothing to draw
export const TRAIL_POINTS_PER_EFOLD = 4;

/**
 * How far the plume has aged, in e-folds of its age past the one it forms
 * at.
 * @param age_s The age, seconds
 * @param start_s The age it forms at, seconds
 * @returns ln(1 + t / t₀)
 */
const plume_cost = (age_s: number, start_s: number) =>
  Math.log1p(Math.max(age_s, 0) / start_s);

/**
 * The age the points start to spread from: the plume's, or the youngest
 * point's if it forms sooner or never.
 * @param start_s The age the plume forms at, seconds
 * @returns It, no younger than TRAIL_MIN_AGE_S
 */
const formation_age = (start_s: number) =>
  Number.isFinite(start_s)
    ? Math.max(start_s, TRAIL_MIN_AGE_S)
    : TRAIL_MIN_AGE_S;

/**
 * The ages the plume's width and ice are worked out at: evenly in its
 * ageing, ln(1 + t / t₀), from the engine out to the trail's length. They
 * stay put, so what is read between them for a puff of some age is the same
 * every frame.
 * @param points How many
 * @param length_s The oldest
 * @param start_s The age the plume forms at, seconds
 * @returns The ages, seconds
 */
export const trail_ages = (
  points: number,
  length_s: number,
  start_s = TRAIL_MIN_AGE_S,
): Float64Array => {
  const count = Math.max(Math.floor(points), 3);
  const oldest = Math.max(length_s, TRAIL_MIN_AGE_S * 2);
  const start = formation_age(start_s);
  const ages = new Float64Array(count);
  const total = plume_cost(oldest, start);

  for (let index = 1; index < count - 1; index++) {
    ages[index] = start * Math.expm1((total * index) / (count - 1));
  }

  ages[count - 1] = oldest;

  return ages;
};

/**
 * How the aircraft flies, the same for every sample of one frame.
 */
export type TrailFlight = {
  /** True airspeed, m/s */
  speedMPerS: number;

  /** The free stream's direction in the canonical frame: aft, up, left */
  cosAlpha: number;
  sinAlpha: number;
  flowZ: number;

  /** Its wake: where the exhaust is carried */
  wake: Wake;

  /** Fuel per metre each engine burns, kilograms */
  fuelPerMetreKg: number;
};

/**
 * One instant of the aircraft's flight through the air.
 */
type Sample = {
  /** Seconds, on the history's own clock */
  time: number;

  /** Where it was in the air, metres, in world axes */
  position: Vector3;

  /** How its canonical frame was turned in the world */
  attitude: Quaternion;

  /** Its flight, which the exhaust it left keeps */
  flight: TrailFlight;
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
  fuelPerMetreKg: number;

  /**
   * Which way the trail runs back through the air there, older, in the
   * canonical frame now: the way the aircraft flew when it left it
   */
  backX: number;
  backY: number;
  backZ: number;

  /** How fast it was left, metres of trail to a second of age */
  speedMPerS: number;
};

/**
 * The aircraft's path through the air, by time.
 */
export class TrailHistory {
  private _samples: Sample[] = [];
  private readonly _position = new Vector3();
  private _time = 0;

  /** Forget everything: the next frame starts a new trail */
  reset() {
    this._samples = [];
    this._time = 0;
    this._position.set(0, 0, 0);
  }

  /** Its clock, seconds: when the exhaust being left now is left */
  get timeS(): number {
    return this._time;
  }

  /** How the canonical frame is turned in the air now */
  get attitude(): Readonly<Quaternion> {
    const samples = this._samples;

    return samples.length > 0 ? samples[samples.length - 1].attitude : identity;
  }

  /** How many seconds of flight it holds */
  get spanS(): number {
    const samples = this._samples;

    return samples.length > 1
      ? samples[samples.length - 1].time - samples[0].time
      : 0;
  }

  /**
   * Fly one frame.
   * @param delta_s How long the frame was, in seconds
   * @param attitude How the canonical frame is turned in the world now
   * @param flight How it flies
   * @param keep_s How many seconds of trail to keep
   */
  advance(
    delta_s: number,
    attitude: Quaternion,
    flight: TrailFlight,
    keep_s: number,
  ) {
    if (delta_s > MAX_GAP_S) {
      this.reset();
    }

    const previous = this._samples[this._samples.length - 1];
    const step_s = Math.max(delta_s, 0);

    if (previous && step_s <= 0) {
      previous.attitude.copy(attitude);
      previous.flight = flight;

      return;
    }

    const steps = previous
      ? Math.min(Math.max(Math.ceil(step_s / MAX_STEP_S), 1), 120)
      : 1;

    for (let step = 1; step <= steps; step++) {
      const turned = previous
        ? scratch_turned.slerpQuaternions(
            previous.attitude,
            attitude,
            step / steps,
          )
        : scratch_turned.copy(attitude);

      // The aircraft flies against the free stream
      const velocity = scratch_vector
        .set(-flight.cosAlpha, -flight.sinAlpha, -flight.flowZ)
        .applyQuaternion(turned)
        .multiplyScalar(flight.speedMPerS);

      if (previous) {
        this._position.addScaledVector(velocity, step_s / steps);
        this._time += step_s / steps;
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
      (this._time - this._samples[1].time > keep_s ||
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
    const laid = create_laid_trails(1, ages.length);

    this.layAll([engine], ages, fallback, laid);

    const [centres] = laid.centres;

    for (let index = 0; index < ages.length; index++) {
      const point = target[index];

      point.x = centres[index * 3];
      point.y = centres[index * 3 + 1];
      point.z = centres[index * 3 + 2];
      point.fuelPerMetreKg = laid.fuelPerMetreKg[index];
      point.backX = laid.back[index * 3];
      point.backY = laid.back[index * 3 + 1];
      point.backZ = laid.back[index * 3 + 2];
      point.speedMPerS = laid.speedMPerS[index];
    }
  }

  /**
   * Lay every engine's trail at once, as `lay` does each. The engines share
   * the path flown, so where the aircraft was at each age is worked out once.
   *
   * Thousands of points a frame: the quaternions are worked on as plain
   * numbers, and what a stretch of the path shares is worked out once for it.
   * @param engines The exhausts' positions in the canonical frame
   * @param ages The ages to lay points at, youngest first
   * @param fallback How it flies, if there is no history yet
   * @param target Where to write them, from `create_laid_trails`
   */
  layAll(
    engines: readonly (readonly [number, number, number])[],
    ages: Float64Array,
    fallback: TrailFlight,
    target: LaidTrails,
  ) {
    const samples = this._samples;
    const last = samples.length - 1;
    const { centres, back, fuelPerMetreKg, speedMPerS } = target;
    const count = ages.length;

    if (last < 0) {
      // Steady flight: straight back along the stream
      const { cosAlpha, sinAlpha, flowZ, speedMPerS: speed } = fallback;

      for (let index = 0; index < count; index++) {
        const at = index * 3;
        const flown = ages[index] * speed;

        for (let engine = 0; engine < engines.length; engine++) {
          const offset = exhaust_offset(
            fallback.wake,
            engines[engine],
            ages[index],
            scratch_offset,
          );
          const centre = centres[engine];

          centre[at] = offset[0] + flown * cosAlpha;
          centre[at + 1] = offset[1] + flown * sinAlpha;
          centre[at + 2] = offset[2] + flown * flowZ;
        }

        back[at] = cosAlpha;
        back[at + 1] = sinAlpha;
        back[at + 2] = flowZ;
        fuelPerMetreKg[index] = fallback.fuelPerMetreKg;
        speedMPerS[index] = speed;
      }

      return;
    }

    const now = samples[last];

    // World to the frame the aircraft has now
    const into_now = scratch_inverse.copy(now.attitude).invert();
    const nx = into_now.x;
    const ny = into_now.y;
    const nz = into_now.z;
    const nw = into_now.w;
    const n00 = 1 - 2 * (ny * ny + nz * nz);
    const n01 = 2 * (nx * ny - nz * nw);
    const n02 = 2 * (nx * nz + ny * nw);
    const n10 = 2 * (nx * ny + nz * nw);
    const n11 = 1 - 2 * (nx * nx + nz * nz);
    const n12 = 2 * (ny * nz - nx * nw);
    const n20 = 2 * (nx * nz - ny * nw);
    const n21 = 2 * (ny * nz + nx * nw);
    const n22 = 1 - 2 * (nx * nx + ny * ny);

    // The stretch of path being walked, between two samples: the turn over
    // it, as three's slerp has it
    let older = last;
    let held = -1;
    let before = now;
    let after = now;
    let span = 0;
    let steady = false;
    let bx = 0;
    let by = 0;
    let bz = 0;
    let bw = 1;
    let theta = 0;
    let sin_theta = 0;

    // The attitude then, into the frame now
    let m00 = 1;
    let m01 = 0;
    let m02 = 0;
    let m10 = 0;
    let m11 = 1;
    let m12 = 0;
    let m20 = 0;
    let m21 = 0;
    let m22 = 1;

    // The flight last read, and each engine's part in its wake: the vortex
    // core it is drawn to, and how fast
    let read: TrailFlight | null = null;
    let wrapped_most_s = 0;

    for (let index = 0; index < count; index++) {
      const age = ages[index];
      const at = index * 3;
      const time = now.time - age;

      // The two samples either side of when this exhaust was left
      while (older > 0 && samples[older].time > time) {
        older--;
      }

      const entered = older !== held;

      if (entered) {
        held = older;
        before = samples[older];
        after = samples[Math.min(older + 1, last)];
        span = after.time - before.time;

        const a = before.attitude;
        const b = after.attitude;
        const dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
        const sign = dot < 0 ? -1 : 1;

        bx = b.x * sign;
        by = b.y * sign;
        bz = b.z * sign;
        bw = b.w * sign;
        steady = a.x === bx && a.y === by && a.z === bz && a.w === bw;
        theta = dot * sign < SLERP_MIN_DOT ? Math.acos(dot * sign) : 0;
        sin_theta = Math.sin(theta);
      }

      const t =
        span > 1e-9 ? Math.min(Math.max((time - before.time) / span, 0), 1) : 0;

      // Held level, the whole stretch has one attitude
      if (entered || !steady) {
        const a = before.attitude;
        let ax = a.x;
        let ay = a.y;
        let az = a.z;
        let aw = a.w;

        if (!steady) {
          let from = 1 - t;
          let to = t;

          if (theta > 0) {
            from = Math.sin(from * theta) / sin_theta;
            to = Math.sin(to * theta) / sin_theta;
          }

          ax = ax * from + bx * to;
          ay = ay * from + by * to;
          az = az * from + bz * to;
          aw = aw * from + bw * to;

          const length = Math.sqrt(ax * ax + ay * ay + az * az + aw * aw);

          ax /= length;
          ay /= length;
          az /= length;
          aw /= length;
        }

        // Then into now, as one turn
        const qx = nx * aw + nw * ax + ny * az - nz * ay;
        const qy = ny * aw + nw * ay + nz * ax - nx * az;
        const qz = nz * aw + nw * az + nx * ay - ny * ax;
        const qw = nw * aw - nx * ax - ny * ay - nz * az;

        m00 = 1 - 2 * (qy * qy + qz * qz);
        m01 = 2 * (qx * qy - qz * qw);
        m02 = 2 * (qx * qz + qy * qw);
        m10 = 2 * (qx * qy + qz * qw);
        m11 = 1 - 2 * (qx * qx + qz * qz);
        m12 = 2 * (qy * qz - qx * qw);
        m20 = 2 * (qx * qz - qy * qw);
        m21 = 2 * (qy * qz + qx * qw);
        m22 = 1 - 2 * (qx * qx + qy * qy);
      }

      const flight = t < 0.5 ? before.flight : after.flight;

      if (flight !== read) {
        read = flight;
        wrapped_most_s = flight.wake.lifetimeS;

        for (let engine = 0; engine < engines.length; engine++) {
          const z = engines[engine][2];
          const core = exhaust_core(flight.wake, z);

          target._cores[engine] = core;
          target._settles[engine] = capture_time(
            flight.wake,
            Math.abs(z - core),
          );
        }
      }

      // Back along the stream it was flown against, then
      const { cosAlpha, sinAlpha, flowZ } = flight;
      const back_x = m00 * cosAlpha + m01 * sinAlpha + m02 * flowZ;
      const back_y = m10 * cosAlpha + m11 * sinAlpha + m12 * flowZ;
      const back_z = m20 * cosAlpha + m21 * sinAlpha + m22 * flowZ;

      back[at] = back_x;
      back[at + 1] = back_y;
      back[at + 2] = back_z;
      fuelPerMetreKg[index] = flight.fuelPerMetreKg;
      speedMPerS[index] = flight.speedMPerS;

      // Where the aircraft was, from where it is. Past the oldest sample:
      // straight on, back along its flight path
      const p = before.position;
      const q = after.position;
      const dx = p.x + (q.x - p.x) * t - now.position.x;
      const dy = p.y + (q.y - p.y) * t - now.position.y;
      const dz = p.z + (q.z - p.z) * t - now.position.z;
      const beyond = Math.max(before.time - time, 0) * flight.speedMPerS;
      const where_x = n00 * dx + n01 * dy + n02 * dz + back_x * beyond;
      const where_y = n10 * dx + n11 * dy + n12 * dz + back_y * beyond;
      const where_z = n20 * dx + n21 * dy + n22 * dz + back_z * beyond;

      // The exhaust where each engine left it, carried by the wake it was
      // left in, as `exhaust_offset` has it, then into the frame now
      const sunk = wake_descent(flight.wake, age);
      const wrapped_s = Math.min(Math.max(age, 0), wrapped_most_s);

      let settle = Number.NaN;
      let left = 0;

      for (let engine = 0; engine < engines.length; engine++) {
        const from = engines[engine];
        const core = target._cores[engine];

        // A pair of engines, as far out on each side, settles alike
        if (target._settles[engine] !== settle) {
          settle = target._settles[engine];
          left = unwrapped_share(settle, wrapped_s);
        }

        const x = from[0];
        const y = from[1] - sunk;
        const z = core + (from[2] - core) * left;
        const centre = centres[engine];

        centre[at] = m00 * x + m01 * y + m02 * z + where_x;
        centre[at + 1] = m10 * x + m11 * y + m12 * z + where_y;
        centre[at + 2] = m20 * x + m21 * y + m22 * z + where_z;
      }
    }
  }
}

// Past this cosine between two attitudes three's slerp mixes them evenly
const SLERP_MIN_DOT = 0.9995;

/**
 * Every engine's trail, laid at the same ages: flat, one entry an age.
 */
export type LaidTrails = {
  /** Where each engine's exhaust is, in the canonical frame now, three an age */
  centres: Float64Array[];

  /** `TrailPoint`'s way back, three an age, and what its exhaust was left with */
  back: Float64Array;
  fuelPerMetreKg: Float64Array;
  speedMPerS: Float64Array;

  /** @internal Each engine's vortex core and the time it takes to reach it */
  _cores: Float64Array;
  _settles: Float64Array;
};

/**
 * Make room for `layAll` to lay trails in.
 * @param engines How many trails
 * @param ages How many ages, at most
 * @returns The room
 */
export const create_laid_trails = (
  engines: number,
  ages: number,
): LaidTrails => ({
  centres: Array.from({ length: engines }, () => new Float64Array(ages * 3)),
  back: new Float64Array(ages * 3),
  fuelPerMetreKg: new Float64Array(ages),
  speedMPerS: new Float64Array(ages),
  _cores: new Float64Array(engines),
  _settles: new Float64Array(engines),
});

const identity = new Quaternion();
const scratch_vector = new Vector3();
const scratch_turned = new Quaternion();
const scratch_inverse = new Quaternion();
const scratch_offset: [number, number, number] = [0, 0, 0];
