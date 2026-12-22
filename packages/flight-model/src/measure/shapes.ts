import type { Object3D } from "three";

/**
 * A part that moves in the air. `@aeronautic/controls`' `ControlSurface` is
 * one: `rig.surfaces` or `findSurfaces(model)` can be given as they are.
 */
export type MovingSurface = {
  /** `elevon`, `aileron`, `elevator`, `stabilator`, `canard`, `rudder` or `flap` */
  kind: string;
  side: "left" | "right" | "centre";
  node: Object3D;

  /** Its limits, in its own unit, and radians per unit */
  min: number;
  max: number;
  scale: number;
};

/**
 * A moving part, measured.
 */
export type ControlPanel = {
  kind: string;
  side: "left" | "right" | "centre";

  /** How far out it starts and stops, metres; or for a rudder, how high */
  from: number;
  to: number;

  /** Its chord, on average, metres */
  chordMeters: number;

  /** How far it turns either way, radians */
  throwRadians: number;
};

/**
 * A fin, or a pair of them, measured.
 */
export type FinShape = {
  /** 1 on the centre line, 2 either side of it */
  count: number;

  /** How far out each stands at its root, and how it leans out, radians */
  offsetMeters: number;
  cantRadians: number;

  /** Its root's height, how tall it is, and its chords */
  rootMeters: number;
  heightMeters: number;
  rootChordMeters: number;
  tipChordMeters: number;

  /** Its root's leading edge, aft of the origin, and its sweep */
  leadingMeters: number;
  sweepRadians: number;
};

/**
 * The body, as drag and stability see it.
 */
export type BodyShape = {
  wettedAreaSquareMeters: number;
  crossSectionSquareMeters: number;
  lengthMeters: number;
  volumeCubicMeters: number;
  sideAreaSquareMeters: number;
  sideAreaAtMeters: number;
};
