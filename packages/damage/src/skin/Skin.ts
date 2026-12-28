import type { CapturedShape } from "@aeronautic/core";
import { Vector3 } from "three";

// The aircraft's surface, from the tables of its captured shape
// See docs/design/damage.md, "The skin"

/** Where a place is along a table: the station before it, and how far past. */
const station = { from: 0, past: 0 };

/** @hot */
const share = (value: number) => Math.min(Math.max(value, 0), 1);

/** @hot */
const stand = (along: number, stations: number) => {
  const place = share(along) * (stations - 1);

  station.from = Math.min(Math.floor(place), stations - 2);
  station.past = place - station.from;
};

/** @hot */
const read = (table: ArrayLike<number>) =>
  table[station.from] +
  (table[station.from + 1] - table[station.from]) * station.past;

/**
 * How square a cross-section is: the power of the superellipse that fills as
 * much of its box, 2 for an ellipse. Within a tenth of the exact one.
 */
const squareness = (area: number, boxArea: number) => {
  const empty = Math.max(1 - area / Math.max(boxArea, 1e-6), 0.02);

  return Math.min(Math.max(Math.sqrt(0.86 / empty), 1.2), 6);
};

const squarenessOf = ({ body }: CapturedShape) =>
  body.areaSquareMeters.map((area, index) =>
    squareness(
      area,
      2 *
        body.halfWidthMeters[index] *
        (body.topMeters[index] - body.bottomMeters[index]),
    ),
  );

/** One place on the skin, and how far what was measured is from it. */
type SkinPlace = {
  /** Metres, negative inside */
  clearanceMeters: number;
  position: Vector3;

  /** Outwards, unit length */
  normal: Vector3;
};

const createPlace = (): SkinPlace => ({
  clearanceMeters: 0,
  position: new Vector3(),
  normal: new Vector3(),
});

/**
 * Keep the way from the skin to a place as its normal and its distance.
 * @hot
 */
const setAway = (place: SkinPlace, x: number, y: number, z: number) => {
  const away = Math.sqrt(x * x + y * y + z * z);

  place.clearanceMeters = away;
  place.normal.set(x, y, z).multiplyScalar(1 / Math.max(away, 1e-9));
};

/**
 * An aircraft's skin: its wing and its body, in the canonical frame (x aft, y
 * up, z along the left wing). Fins and tailplanes are not in it.
 * @internal
 */
export class Skin {
  readonly capture: CapturedShape;

  /** The step a flow along it is followed by, metres */
  readonly stepMeters: number;

  protected readonly wing = createPlace();
  protected readonly body = createPlace();
  protected readonly squareness: Float32Array;

  constructor(capture: CapturedShape) {
    this.capture = capture;
    this.squareness = squarenessOf(capture);
    this.stepMeters = Math.max(capture.airframe.fuselageLengthMeters, 0.1) / 32;
  }

  /**
   * The skin nearest to a place.
   * @param point The place
   * @returns One kept and rewritten
   * @hot
   */
  nearest(point: Vector3): Readonly<SkinPlace> {
    this.placeOnWing(point);
    this.placeOnBody(point);

    return this.wing.clearanceMeters < this.body.clearanceMeters
      ? this.wing
      : this.body;
  }

  /** A thin plate, thickest in its middle and sharp at both edges. @hot */
  protected placeOnWing({ x, y, z }: Vector3) {
    const { shape } = this.capture;
    const { semispanMeters, rootSpanMeters } = shape;
    const { wing } = this;
    const side = z < 0 ? -1 : 1;
    const span = Math.min(Math.max(z * side, rootSpanMeters), semispanMeters);

    stand(span / semispanMeters, shape.chordMeters.length);

    const chord = Math.max(read(shape.chordMeters), 1e-3);
    const leading = read(shape.leadingMeters);
    const along = share((x - leading) / chord);
    const half = read(shape.thickness) * chord * 2 * along * (1 - along);
    const above = y - read(shape.midMeters);
    const face = above < 0 ? -1 : 1;
    const over = above * face - half;

    wing.position.set(leading + along * chord, y - over * face, span * side);

    const beyondX = x - wing.position.x;
    const beyondZ = z - wing.position.z;

    if (Math.abs(beyondX) + Math.abs(beyondZ) < 1e-6) {
      wing.clearanceMeters = over;
      wing.normal.set(0, face, 0);
    } else {
      // Past an edge, level with its thickness
      wing.position.y = over > 0 ? wing.position.y : y;
      setAway(wing, beyondX, y - wing.position.y, beyondZ);
    }
  }

  /** Straight out from the middle of its cross-section. @hot */
  protected placeOnBody({ x, y, z }: Vector3) {
    const { airframe, body: tables } = this.capture;
    const { noseMeters, fuselageLengthMeters } = airframe;
    const { body } = this;
    const nose = -noseMeters;
    const along = share((x - nose) / fuselageLengthMeters);

    stand(along, tables.topMeters.length);

    const top = read(tables.topMeters);
    const halfHeight = Math.max((top - read(tables.bottomMeters)) / 2, 1e-3);
    const halfWidth = Math.max(read(tables.halfWidthMeters), 1e-3);
    const power = read(this.squareness);
    const middle = top - halfHeight;
    const up = y - middle;
    const acrossShare = Math.abs(z) / halfWidth;
    const upShare = Math.abs(up) / halfHeight;
    const out = (acrossShare ** power + upShare ** power) ** (1 / power);
    const beyondX = x - (nose + along * fuselageLengthMeters);

    if (out < 1e-3) {
      body.position.set(x - beyondX, top, 0);
      body.normal.set(0, 1, 0);
      body.clearanceMeters = -halfHeight;
    } else {
      body.position.set(x - beyondX, middle + up / out, z / out);
      body.normal
        .set(
          0,
          (Math.sign(up) * upShare ** (power - 1)) / halfHeight,
          (Math.sign(z) * acrossShare ** (power - 1)) / halfWidth,
        )
        .normalize();
      body.clearanceMeters = (1 - 1 / out) * Math.sqrt(up * up + z * z);
    }

    if (Math.abs(beyondX) < 1e-6) return;

    // Ahead of the nose or behind the tail
    if (out <= 1) body.position.set(x - beyondX, y, z);

    setAway(body, beyondX, y - body.position.y, z - body.position.z);
  }
}
