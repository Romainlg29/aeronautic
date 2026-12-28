import { Vector3 } from "three";
import type { PuffLook } from "../look";
import type { PuffLayer } from "../puffs/PuffLayer";
import { randomShare } from "../random";
import { SkinFlow, type PlacedSkin } from "../skin/SkinFlow";
import type { DamageLevel, DamagePoint, DamageShape } from "./damageOptions";

/**
 * Floats a puff keeps: where it left in the air, when, how thick, how wide,
 * and how much it spreads.
 */
const STRIDE = 7;

/** How long a tongue of flame takes from the hole to its tip, seconds. */
const FLAME_SECONDS = 0.3;

/** The airspeed at which the flames are half drawn out, m/s. */
const HALF_DRAWN_METERS_PER_SECOND = 15;

/**
 * Puffs of smoke laid along the skin, from the hole to where it leaves it.
 * @internal
 */
export const SKIN_PUFFS = 6;

const DEFAULT_LEVEL: Required<DamageLevel> = {
  smoke: 1,
  fire: 0,
  radiusMeters: 0.45,
};

/**
 * What a trail is flown and laid with.
 * @internal
 */
export type TrailAir = {
  timeSeconds: number;

  /** The aircraft's velocity through the air, world axes, m/s */
  velocity: Vector3;

  /** How far the air has moved from the aircraft since the start, metres */
  drift: Vector3;
  settings: DamageShape & PuffLook;
  flames: number;
};

const middle = new Vector3();

/** A level without what was left out, for the defaults to fill. */
const definedLevel = ({ smoke, fire, radiusMeters }: DamageLevel) => ({
  ...(smoke !== undefined && { smoke }),
  ...(fire !== undefined && { fire }),
  ...(radiusMeters !== undefined && { radiusMeters }),
});

/** How far the airspeed draws the flames and the smoke out, 0 to 1. @hot */
const drawnOut = (speed: number) =>
  speed / (speed + HALF_DRAWN_METERS_PER_SECOND);

/** @hot */
const share = (value: number) => Math.min(Math.max(value, 0), 1);

/**
 * The smoke one point leaves, and the fire at it. The smoke's puffs are kept
 * where they left in the air, in a ring; the flames are worked out each frame.
 * @internal
 */
export class DamageTrail {
  /** Where it leaves from now, from the group's origin, world axes, metres */
  readonly source = new Vector3();

  /** The point, or null once it is put out */
  point: DamagePoint | null;
  level: Required<DamageLevel>;

  /** The way the air takes from there, along the skin if there is one */
  protected readonly flow = new SkinFlow();

  /** Where the smoke leaves the aircraft, as `source` is kept */
  protected readonly release = new Vector3();
  protected readonly stream = new Vector3();

  protected readonly seed: number;
  protected readonly puffs: Float32Array;
  protected readonly capacity: number;

  /** Puffs left since the start: the last is `left - 1`, in the ring */
  protected left = 0;
  protected nextSeconds: number;

  constructor(point: DamagePoint, puffs: number, timeSeconds: number) {
    this.point = point;
    this.level = { ...DEFAULT_LEVEL, ...definedLevel(point) };
    this.capacity = puffs;
    this.puffs = new Float32Array(puffs * STRIDE);
    this.seed = Math.floor(Math.random() * 2 ** 30);
    this.nextSeconds = timeSeconds;
  }

  setLevel(level: DamageLevel) {
    this.level = { ...DEFAULT_LEVEL, ...definedLevel(level) };
  }

  /** Whether none of its smoke is left, and none is to come. @hot */
  isGone({ timeSeconds, settings }: TrailAir): boolean {
    return (
      this.point === null &&
      timeSeconds - this.nextSeconds > settings.smokeSeconds
    );
  }

  /**
   * Find the way its smoke and its flames take now, its source placed.
   * @param air The air
   * @param placed The aircraft's skin, if it has one
   * @hot
   */
  follow({ velocity }: TrailAir, placed: PlacedSkin) {
    const { flow, point, release, source, stream } = this;

    if (point === null) return;

    const speed = velocity.length();
    const drawn = drawnOut(speed);

    // Swept back by the air, and up without any
    stream.copy(velocity).multiplyScalar(-1 / Math.max(speed, 1e-6));
    stream.multiplyScalar(drawn);
    stream.y += (1 - drawn) ** 2;
    stream.normalize();
    flow.trace(
      source,
      stream,
      point.onSkin === false ? null : placed,
      this.level.radiusMeters / 2,
    );
    flow.at(flow.lengthMeters, release);
  }

  /**
   * Leave the smoke there is to leave by now.
   * @param air The air, after its clock has moved on
   * @hot
   */
  emit(air: TrailAir) {
    const { settings, timeSeconds } = air;
    const every = settings.smokeSeconds / Math.max(this.capacity - 1, 1);

    if (this.point === null || !(every > 0)) return;

    // After a long pause, only what is still in the air
    this.nextSeconds = Math.max(
      this.nextSeconds,
      timeSeconds - settings.smokeSeconds,
    );

    while (this.nextSeconds <= timeSeconds) {
      this.leave(air);
      this.nextSeconds += every;
    }
  }

  /** The smoke, a stretch from each puff left to the one after. @hot */
  laySmoke(layer: PuffLayer, air: TrailAir) {
    const { settings, timeSeconds } = air;
    const { puff } = layer;
    const first = Math.max(this.left - this.capacity, 0);

    puff.isGlow = false;
    puff.heat = 0;

    for (let index = first; index < this.left; index++) {
      const at = (index % this.capacity) * STRIDE;
      const age = timeSeconds - this.puffs[at + 3];
      const thick = this.puffs[at + 4];
      const gone = age / settings.smokeSeconds;

      if (gone >= 1 || thick <= 0) continue;

      this.place(index, air, puff.position);

      // The newest reaches back to the hole, until the next leaves
      if (index + 1 < this.left) this.place(index + 1, air, puff.axis);
      else if (this.point !== null) puff.axis.copy(this.release);
      else puff.axis.copy(puff.position);

      puff.axis.sub(puff.position).multiplyScalar(0.5);
      puff.position.add(puff.axis);
      puff.radiusMeters =
        this.puffs[at + 5] +
        this.puffs[at + 6] * settings.spreadMeters * Math.sqrt(age);
      puff.opacity = settings.smokeOpacity * share(thick) * (1 - gone) ** 1.2;
      puff.erosion = 0.1 + gone * 0.6;
      puff.faded = share(gone * 1.3);
      puff.seed = this.draw(index, 4) + age * 0.02;
      layer.add();
    }

    if (this.point !== null && this.flow.lengthMeters > 0) {
      this.layAlongSkin(layer, air);
    }
  }

  /** The tongues of flame, one after the other from the hole. @hot */
  layFire(layer: PuffLayer, air: TrailAir) {
    const { fire, radiusMeters } = this.level;

    if (this.point === null || fire <= 0) return;

    const { settings, flames, timeSeconds, velocity } = air;
    const isOnSkin = this.flow.lengthMeters > 0;
    const { puff } = layer;
    const speed = velocity.length();
    const drawn = drawnOut(speed);
    const reach =
      settings.flameLengthMeters * (0.3 + 0.7 * drawn) * (0.4 + 0.6 * fire);

    puff.isGlow = false;
    puff.faded = 0;

    for (let index = 0; index < flames; index++) {
      const turns = timeSeconds / FLAME_SECONDS + index / flames;
      const cycle = Math.floor(turns);
      const out = turns - cycle;
      const name = cycle * flames + index;
      const width = 0.75 + 0.6 * this.draw(name, 5);
      const wander = radiusMeters * (0.4 + 1.6 * out);

      const long = (reach / flames) * (0.6 + 1.6 * drawn);

      // On the skin none reaches ahead of the hole, over the edge
      const half = isOnSkin ? Math.min(long, reach * out) : long;

      // Along its way, which bends with the skin
      this.flow.at(reach * out + half * 0.5, puff.axis);
      this.flow.at(Math.max(reach * out - half * 0.5, 0), puff.position);
      puff.axis.sub(puff.position).normalize().multiplyScalar(half);
      this.flow.at(reach * out, puff.position);
      puff.position.x += (this.draw(name, 6) - 0.5) * wander;
      puff.position.y += (this.draw(name, 7) - 0.5) * wander;
      puff.position.z += (this.draw(name, 8) - 0.5) * wander;
      puff.radiusMeters =
        radiusMeters * width * (0.9 + 1.5 * out) * (0.6 + 0.4 * fire);
      puff.heat = (1 - out * 0.85) * (0.55 + 0.45 * fire);
      puff.opacity = share(out * 6) * (1 - out) ** 0.6 * 0.9;
      puff.erosion = 0.1 + out * 0.4;
      puff.seed = this.draw(name, 9);
      layer.add();
    }
  }

  /** How bright its fire is now, flickering, 0 to 1. @hot */
  flicker(timeSeconds: number): number {
    if (this.point === null) return 0;

    const step = timeSeconds * 14;
    const from = this.draw(Math.floor(step), 10);
    const to = this.draw(Math.floor(step) + 1, 10);

    return this.level.fire * (0.6 + 0.4 * (from + (to - from) * (step % 1)));
  }

  /**
   * The smoke still on the aircraft: a stretch at a time, as the puffs a
   * trail keeps leave too far apart at speed to bend with the skin.
   * @hot
   */
  protected layAlongSkin(layer: PuffLayer, { settings, velocity }: TrailAir) {
    const { flow, level } = this;
    const { puff } = layer;
    const speed = velocity.length() + settings.riseMetersPerSecond;
    const long = flow.lengthMeters / SKIN_PUFFS;
    const spread =
      (0.3 + 0.7 * drawnOut(velocity.length())) * settings.spreadMeters;

    if (level.smoke <= 0) return;

    puff.erosion = 0.1;
    puff.faded = 0;

    for (let index = 0; index < SKIN_PUFFS; index++) {
      const from = index * long;

      flow.at(from, puff.position);
      flow.at(from + long, puff.axis);
      puff.axis.sub(puff.position).multiplyScalar(0.5);
      puff.position.add(puff.axis);
      puff.radiusMeters =
        level.radiusMeters +
        spread * Math.sqrt((from + long / 2) / Math.max(speed, 0.1));

      // Thin over the fire's root, which it would hide
      puff.opacity =
        settings.smokeOpacity *
        share(level.smoke) *
        (1 - share(level.fire) * (1 - (index + 0.5) / SKIN_PUFFS));

      // Billows go down the line as the trail's do
      puff.seed = this.draw(this.left - index, 4);
      layer.add();
    }
  }

  /** @hot */
  protected draw(puff: number, which: number): number {
    return randomShare(this.seed, puff * 16 + which);
  }

  /** Where a puff is by now: carried by the air, wandering and climbing. @hot */
  protected place(index: number, air: TrailAir, target: Vector3) {
    const { settings, timeSeconds, drift } = air;
    const at = (index % this.capacity) * STRIDE;
    const age = timeSeconds - this.puffs[at + 3];
    const wander =
      this.puffs[at + 6] * settings.spreadMeters * Math.sqrt(age) * 1.3;

    target.fromArray(this.puffs, at).add(drift);
    target.x += (this.draw(index, 0) - 0.5) * wander;
    target.y +=
      (this.draw(index, 1) - 0.5) * wander + settings.riseMetersPerSecond * age;
    target.z += (this.draw(index, 2) - 0.5) * wander;
  }

  /** Leave one puff, at `nextSeconds`: a moment ago, so already behind. */
  protected leave({ timeSeconds, velocity, drift }: TrailAir) {
    const at = (this.left % this.capacity) * STRIDE;
    const ago = timeSeconds - this.nextSeconds;
    const { puffs, release, level } = this;

    middle
      .copy(release)
      .addScaledVector(velocity, -ago)
      .sub(drift)
      .toArray(puffs, at);
    puffs[at + 3] = this.nextSeconds;
    puffs[at + 4] = level.smoke * (0.88 + 0.12 * this.draw(this.left, 11));
    puffs[at + 5] = level.radiusMeters;
    puffs[at + 6] = 0.3 + 0.7 * drawnOut(velocity.length());
    this.left++;
  }
}
