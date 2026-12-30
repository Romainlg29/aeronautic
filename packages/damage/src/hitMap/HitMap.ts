import { Vector3, type Vector3Like } from "three";
import { BurstSides, type BurstSide } from "./BurstSides";
import { HitWalk } from "./HitWalk";
import type {
  HitMapBurst,
  HitMapContents,
  HitMapHit,
  HitMapShot,
} from "./hitMapTypes";

/** Two steps that fill a square evenly, however many (Roberts's R2). */
const SCATTER_U = 0.754_877_666_246_693;
const SCATTER_V = 0.569_840_290_998_053;

/** Ways to follow for a burst, unless it says how many. */
const RAYS = 256;

/** How far off it is seen from for its areas, in lengths of its grid. */
const FAR = 1e4;

const away = new Vector3();

/** Where a way goes through a side of the cube, along its two axes. */
const through = new Float64Array(2);

/** How many fragments the way at hand stands for. */
const hits = new Float64Array(1);

/** @hot */
const past = (value: number) => value - Math.floor(value);

/** @hot */
const lengthOf = (x: number, y: number, z: number) =>
  Math.sqrt(x * x + y * y + z * z);

const createHit = (): HitMapHit => ({
  part: 0,
  fraction: 0,
  position: new Vector3(),
});

/** A burst with nothing left out. */
type WholeBurst = Required<HitMapBurst>;

/**
 * Which part of an aircraft a round or a fragment reaches first, and what is
 * behind it. A lookup gives the same bits as the Rust reader,
 * `aeronautic-hit-map`, so a server and a page agree on every hit.
 * @example
 * ```ts
 * import type { HitMap, HitMapHit } from "@aeronautic/damage";
 * import { Vector3 } from "three";
 *
 * const hit: HitMapHit = { part: 0, fraction: 0, position: new Vector3() };
 * const shot = { state: 0 };
 *
 * // In a frame: nothing is allocated
 * export const partHit = (jet: HitMap, from: Vector3, to: Vector3) =>
 *   jet.trace(shot, from, to, hit) && jet.parts[hit.part];
 * ```
 */
export class HitMap {
  /** The side of a cell, and so about how far off a hit can be */
  readonly cellMeters: number;

  /** The names of the parts, as `left wing` */
  readonly parts: readonly string[];

  /** The names of the aircraft's states, as `clean` or `gear down` */
  readonly states: readonly string[];

  protected readonly contents: HitMapContents;
  protected readonly walk: HitWalk;
  protected readonly sides: BurstSides;
  protected readonly bursting: WholeBurst = {
    state: 0,
    fragments: 0,
    rays: 0,
    seed: 0,
    depthMeters: 0,
  };

  constructor(contents: HitMapContents) {
    this.cellMeters = contents.cellMeters;
    this.parts = contents.parts;
    this.states = contents.states;
    this.contents = contents;
    this.walk = new HitWalk(contents);
    this.sides = new BurstSides(contents);
  }

  /**
   * The number of a part, as in a hit. Ask once and keep it.
   * @param name Its name when it was captured
   * @returns Its number
   */
  part(name: string): number {
    return this.find("part", this.parts, name);
  }

  /**
   * The number of a state, for a shot. Ask once and keep it.
   * @param name Its name when it was captured
   * @returns Its number
   */
  state(name: string): number {
    return this.find("state", this.states, name);
  }

  /**
   * The first part on a straight way: a round's through one frame, or from a
   * hit's position on, `beyond` its part, for what is behind it.
   * @param shot The aircraft's state, and what to go through
   * @param from Where it starts, in the model's own frame
   * @param end Where it ends, in the same frame
   * @param target Where to write the hit. Pass your own in a frame, as the
   *   default is a new object
   * @returns The target, or null when nothing is hit
   * @hot
   */
  trace(
    shot: HitMapShot,
    from: Vector3Like,
    end: Vector3Like,
    target: HitMapHit = createHit(),
  ): HitMapHit | null {
    const { walk } = this;
    const beyond = shot.beyond ?? -1;

    this.startAt(from);
    walk.ends[0] = end.x;
    walk.ends[1] = end.y;
    walk.ends[2] = end.z;
    if (beyond >= 0) walk.through[beyond] = 1;

    const isHit = walk.walk(shot.state);

    if (beyond >= 0) walk.through[beyond] = 0;
    if (!isHit) return null;

    const { fraction, part } = walk;

    target.part = part;
    target.fraction = fraction;
    target.position.set(
      from.x + (end.x - from.x) * fraction,
      from.y + (end.y - from.y) * fraction,
      from.z + (end.z - from.z) * fraction,
    );

    return target;
  }

  /**
   * How many of a burst's fragments reach each part, on average: more on what
   * is near it, and on what is behind something else only within `depthMeters`.
   * @param burst The aircraft's state, and how many fragments there are
   * @param at Where it bursts, in the model's own frame
   * @param tally What to add them to, a number for each part. Pass your own in
   *   a frame, as the default is a new array
   * @returns The tally
   * @hot
   */
  burst(
    burst: HitMapBurst,
    at: Vector3Like,
    tally: Float64Array = new Float64Array(this.parts.length),
  ): Float64Array {
    const { bursting } = this;

    bursting.state = burst.state;
    bursting.fragments = burst.fragments ?? 1000;
    bursting.rays = burst.rays ?? RAYS;
    bursting.seed = burst.seed ?? 0;
    bursting.depthMeters = burst.depthMeters ?? 0;

    return this.spread(at, tally);
  }

  /**
   * How much of each part is seen from far off in a direction: the odds of
   * what a round from there hits.
   * @param look The aircraft's state, and how many ways to follow
   * @param look.state The state's number, from `state`
   * @param look.rays About how many. 256 by default
   * @param toward The way from the aircraft to there, in the model's own frame.
   *   Of any length but zero
   * @param tally What to add the square meters to, a number for each part
   * @returns The tally
   * @hot
   */
  exposedSquareMeters(
    look: Pick<HitMapBurst, "state" | "rays">,
    toward: Vector3Like,
    tally: Float64Array = new Float64Array(this.parts.length),
  ): Float64Array {
    const { bursting, contents } = this;
    const { cellMeters, least, size } = contents;
    const brick = 4 * cellMeters;

    // As the reader in Rust has it, from the far corner back
    const wide = least[0] + size[0] * brick - least[0];
    const high = least[1] + size[1] * brick - least[1];
    const long = least[2] + size[2] * brick - least[2];
    const far = FAR * lengthOf(wide, high, long);
    const scale = far / lengthOf(toward.x, toward.y, toward.z);

    away.set(
      least[0] + wide * 0.5 + toward.x * scale,
      least[1] + high * 0.5 + toward.y * scale,
      least[2] + long * 0.5 + toward.z * scale,
    );
    bursting.state = look.state;
    bursting.fragments = 4 * Math.PI * far * far;
    bursting.rays = look.rays ?? RAYS;
    bursting.seed = 0;
    bursting.depthMeters = 0;

    return this.spread(away, tally);
  }

  /** Follow the ways of the burst at hand to all sides. @hot */
  protected spread(at: Vector3Like, tally: Float64Array): Float64Array {
    const { bursting, sides } = this;
    let ray = 0;

    bursting.rays = Math.max(Math.floor(bursting.rays), 1);
    sides.place(at);
    for (const side of sides.sides) {
      if (side.area > 0) ray = this.throwAt(side, at, ray, tally);
    }

    return tally;
  }

  /** Follow the ways through one side of the cube, from the `ray`th. @hot */
  protected throwAt(
    side: BurstSide,
    at: Vector3Like,
    ray: number,
    tally: Float64Array,
  ): number {
    const { bursting, sides, walk } = this;
    const { depthMeters, fragments, seed, state } = bursting;
    const rays = Math.ceil((bursting.rays * side.area) / sides.area);
    const wanted = Math.ceil(Math.sqrt((rays * side.sizeU) / side.sizeV));
    const columns = Math.min(Math.max(wanted, 1), rays);
    const rows = Math.ceil(rays / columns);
    const count = columns * rows;
    const each = (fragments * side.area) / count / (4 * Math.PI);

    for (let square = 0; square < count; square++) {
      const row = Math.floor(square / columns);
      const column = square - row * columns;
      const across = past(seed + (ray + square) * SCATTER_U);
      const down = past(seed + (ray + square) * SCATTER_V);

      through[0] = side.leastU + side.sizeU * ((column + across) / columns);
      through[1] = side.leastV + side.sizeV * ((row + down) / rows);
      this.startAt(at);
      this.aim(side);
      if (walk.walk(state)) {
        const squared = 1 + through[0] * through[0] + through[1] * through[1];

        hits[0] = each / (squared * Math.sqrt(squared));
        tally[walk.part] += hits[0];
        if (depthMeters > 0) this.goOn(state, depthMeters, tally);
      }
    }

    return ray + count;
  }

  /**
   * Count every other part within a depth behind the hit at hand, once each.
   * Each is looked for from the hit on: going on from the last one could turn
   * back and forth where two parts meet.
   * @hot
   */
  protected goOn(state: number, depthMeters: number, tally: Float64Array) {
    const { ends, fraction, starts, through: passed } = this.walk;
    const alongX = ends[0] - starts[0];
    const alongY = ends[1] - starts[1];
    const alongZ = ends[2] - starts[2];
    const share = depthMeters / lengthOf(alongX, alongY, alongZ);
    const end = Math.min(fraction + share, 1);

    ends[0] = starts[0] + alongX * end;
    ends[1] = starts[1] + alongY * end;
    ends[2] = starts[2] + alongZ * end;
    starts[0] += alongX * fraction;
    starts[1] += alongY * fraction;
    starts[2] += alongZ * fraction;
    passed[this.walk.part] = 1;
    while (this.walk.walk(state)) {
      tally[this.walk.part] += hits[0];
      passed[this.walk.part] = 1;
    }
    passed.fill(0);
  }

  /** @hot */
  protected startAt({ x, y, z }: Vector3Like) {
    const { starts } = this.walk;

    starts[0] = x;
    starts[1] = y;
    starts[2] = z;
  }

  /** Put the end of the way `through` a side past the grid. @hot */
  protected aim({ axis, farthest, sign }: BurstSide) {
    const { ends, starts } = this.walk;
    const across = (axis + 1) % 3;
    const up = (axis + 2) % 3;

    ends[axis] = starts[axis] + farthest * sign;
    ends[across] = starts[across] + farthest * through[0];
    ends[up] = starts[up] + farthest * through[1];
  }

  protected find(kind: string, names: readonly string[], name: string): number {
    const index = names.indexOf(name);

    if (index < 0) {
      throw new Error(
        `@aeronautic/damage: the hit map has no ${kind} "${name}", only ${names.join(", ")}`,
      );
    }

    return index;
  }
}
