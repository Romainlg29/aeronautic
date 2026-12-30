import type { Vector3 } from "three";

/** What a `.hitmap` file holds, read in place. */
export type HitMapContents = {
  /** The side of a cell, and so about how far off a hit can be */
  cellMeters: number;

  /** The grid's least corner, in the model's own frame */
  least: readonly [number, number, number];

  /** Bricks of 4 × 4 × 4 cells along x, y and z */
  size: readonly [number, number, number];

  /** The names of the parts, as `left wing` */
  parts: readonly string[];

  /** The names of the aircraft's states, as `clean` */
  states: readonly string[];

  /** Two words of bits and the first cell of each brick */
  bricks: Uint32Array;

  /** By state, z, y and x: a brick's number from 1, or 0 for an empty one */
  grids: Uint16Array;

  /** The part in each cell */
  cells: Uint8Array;
};

/** What flies through the aircraft. */
export type HitMapShot = {
  /** The aircraft's state, from `HitMap.state` */
  state: number;

  /**
   * A part to go through, by its number: what is found is then the first other
   * one. By default it stops at any
   */
  beyond?: number;
};

/** The first part that something flying straight reaches. */
export type HitMapHit = {
  /** Its number: `HitMap.parts` has its name */
  part: number;

  /** How far along the way, from 0 to 1 */
  fraction: number;

  /** In the model's own frame, to about a cell */
  position: Vector3;
};

/** Fragments that fly off evenly to all sides. */
export type HitMapBurst = {
  /** The aircraft's state, from `HitMap.state` */
  state: number;

  /** How many, of which most miss. 1000 by default */
  fragments?: number;

  /**
   * How many ways to follow in their place, up to about twice as many. More
   * are steadier and take longer. 256 by default
   */
  rays?: number;

  /** From 0 to 1: another one spreads the ways otherwise. 0 by default */
  seed?: number;

  /**
   * How far a fragment goes on behind what it hits first, meters. It counts
   * once for each part on that way. 0 by default: it stops at the first
   */
  depthMeters?: number;
};
