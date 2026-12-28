import { Vector3, type Matrix4 } from "three";
import type { Skin } from "./Skin";

/** Places kept along a way: a body's length of steps, and some over. */
const PLACES = 40;

/** Metres off the skin a point may be and still be put on it. */
const REACH_METERS = 1;

/** The skin falling away this steeply lets the air go: 30°, as its sine. */
const LETS_GO = 0.5;

/** How fast what flows along the skin thickens away from it. */
const LIFTS = 0.15;

const place = new Vector3();
const way = new Vector3();
const outward = new Vector3();
const landed = new Vector3();
const last = new Vector3();

/**
 * A skin, and where it is now.
 * @internal
 */
export type PlacedSkin = {
  skin: Skin | null;

  /** Its frame to the world's axes, from the effect's origin, and back */
  toWorld: Matrix4;
  toSkin: Matrix4;
};

/**
 * The way the air takes from a hole along the skin, to where it leaves it: a
 * trailing edge, the tail, or a side that falls away.
 * @internal
 */
export class SkinFlow {
  /** How long the way along the skin is, metres. 0 off the skin */
  lengthMeters = 0;

  protected readonly places = new Float32Array(PLACES * 3);
  protected readonly lengths = new Float32Array(PLACES);
  protected count = 0;

  /** Which way it goes once off the skin, unit length */
  protected readonly stream = new Vector3();

  /**
   * Follow the air from a point.
   * @param source From the effect's origin, world axes. Moved onto the skin
   * @param stream Which way the air goes, world axes, unit length
   * @param placed The skin, or null to go straight back
   * @param thickMeters How far off the skin the middle of it may get
   * @hot
   */
  trace(
    source: Vector3,
    stream: Vector3,
    placed: PlacedSkin | null,
    thickMeters: number,
  ) {
    this.stream.copy(stream);
    this.count = 0;
    this.lengthMeters = 0;

    if (!placed?.skin) return this.keep(source);

    const { skin, toSkin, toWorld } = placed;

    place.copy(source).applyMatrix4(toSkin);

    const hole = skin.nearest(place);

    if (hole.clearanceMeters > REACH_METERS) return this.keep(source);

    place.copy(hole.position);
    outward.copy(hole.normal);
    source.copy(place).applyMatrix4(toWorld);
    this.keep(source);
    way.copy(stream).transformDirection(toSkin).multiplyScalar(skin.stepMeters);

    let off = 0;

    while (this.count < PLACES) {
      // Along the skin, not into it: a step through a thin wing would come out
      // on its other side
      place.add(way).addScaledVector(outward, Math.max(-way.dot(outward), 0));

      const { clearanceMeters, position, normal } = skin.nearest(place);

      if (clearanceMeters - off > LETS_GO * skin.stepMeters) return;

      off = Math.min(off + LIFTS * skin.stepMeters, thickMeters);
      outward.copy(normal);
      place.copy(position).addScaledVector(normal, off);
      this.keep(landed.copy(place).applyMatrix4(toWorld));
    }
  }

  /**
   * Where the air is, so far from the hole.
   * @param meters How far along its way
   * @param target Where to write it, from the effect's origin, world axes
   * @returns The target
   * @hot
   */
  at(meters: number, target: Vector3): Vector3 {
    const { count, lengths, places, stream } = this;
    let index = 1;

    while (index < count && lengths[index] < meters) index++;

    if (index >= count) {
      return target
        .fromArray(places, (count - 1) * 3)
        .addScaledVector(stream, meters - this.lengthMeters);
    }

    const from = lengths[index - 1];
    const past = (meters - from) / Math.max(lengths[index] - from, 1e-6);

    last.fromArray(places, index * 3);

    return target.fromArray(places, (index - 1) * 3).lerp(last, past);
  }

  /** @hot */
  protected keep(position: Vector3) {
    const { count, lengths, places } = this;

    if (count > 0) {
      last.fromArray(places, (count - 1) * 3);
      this.lengthMeters += last.distanceTo(position);
    }

    position.toArray(places, count * 3);
    lengths[count] = this.lengthMeters;
    this.count++;
  }
}
