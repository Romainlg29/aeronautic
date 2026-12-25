import {
  degreesToRadians,
  radiansToDegrees,
  takeSettings,
} from "@aeronautic/core";
import { Vector2, Vector3 } from "three";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import { type HudStyle, type HudSymbol, styledSymbol } from "./symbolTypes";

// The ladder lies on the world: each rung is where that angle is
// See docs/design/hud.md

/**
 * How a pitch ladder is drawn.
 */
export type HudPitchLadderOptions = HudStyle & {
  /** Between two rungs. 5° by default */
  stepRadians?: number;

  /**
   * What its middle keeps to: the `flightPath`, by default, or the
   * `boresight`
   */
  follows?: "flightPath" | "boresight";

  /** From a rung's middle to where it starts, on both sides. 22 mrad */
  gapRadians?: number;

  /** From its middle to where it ends. 66 mrad */
  endRadians?: number;

  /** How long its tips towards the horizon are. 7 mrad; 0 leaves them out */
  tipRadians?: number;

  /** From the horizon's middle to its ends. 0.11 by default */
  horizonRadians?: number;

  /** Dashes on each side of a rung below the horizon. 4; 1 is a solid one */
  dashes?: number;

  /** Where the rungs' numbers are. `both` sides by default */
  labels?: "both" | "left" | "right" | "none";

  /**
   * How far from the field's sides, and from its bottom and top, its rungs
   * stay: clear of the scales. 0.12 and 0.075 by default
   */
  marginRadians?: readonly [number, number];
};

type Ladder = Required<Omit<HudPitchLadderOptions, keyof HudStyle>>;

const DEFAULTS: Ladder = {
  stepRadians: degreesToRadians(5),
  follows: "flightPath",
  gapRadians: 0.022,
  endRadians: 0.066,
  tipRadians: 0.007,
  horizonRadians: 0.11,
  dashes: 4,
  labels: "both",
  marginRadians: [0.12, 0.075],
};

/** From a rung's end to the middle of its number */
const LABEL = 0.012;

/** Less of a rung than this ahead, 60° off, and it is not in any field */
const LEAST_AHEAD = 0.5;

/** Wings vertical, the rungs' middles run along the edge itself */
const EDGE = 0.01;

/** How far along a rung its direction is taken */
const BESIDE = 0.04;

const offset = new Vector2();
const middle = new Vector3();
const beside = new Vector3();

/** Where rungs may be: the field less the margins. Written every frame */
type Bounds = { left: number; right: number; bottom: number; top: number };

/** @hot */
const readBounds = (
  situation: HudSituation,
  { marginRadians }: Ladder,
  bounds: Bounds,
) => {
  const { fieldLeft, fieldRight, fieldBottom, fieldTop } = situation;

  // In a field too narrow for them, down its middle
  const wide = Math.min(marginRadians[0], (fieldRight - fieldLeft) / 2);
  const high = Math.min(marginRadians[1], (fieldTop - fieldBottom) / 2);

  bounds.left = fieldLeft + wide;
  bounds.right = fieldRight - wide;
  bounds.bottom = fieldBottom + high;
  bounds.top = fieldTop - high;
};

/** @hot */
const clamp = (value: number, least: number, most: number) =>
  Math.min(Math.max(value, least), most);

/** @hot */
const isClear = ({ x, y }: Vector3, bounds: Bounds) =>
  x >= bounds.left - EDGE &&
  x <= bounds.right + EDGE &&
  y >= bounds.bottom - EDGE &&
  y <= bounds.top + EDGE;

/**
 * One side of a rung, on the pen placed and turned to it: solid above the
 * horizon, dashed below, its tip towards the horizon.
 * @hot
 */
const drawSide = (
  pen: HudPen,
  ladder: Ladder,
  side: number,
  degrees: number,
) => {
  const { gapRadians: gap, endRadians: end, tipRadians: tip } = ladder;
  const dashes = degrees > 0 ? 1 : Math.max(Math.round(ladder.dashes), 1);
  const dash = (end - gap) / (dashes * 2 - 1);

  for (let index = 0; index < dashes; index++) {
    const from = gap + index * 2 * dash;

    pen.line(side * from, 0, side * (from + dash), 0);
  }

  if (tip !== 0) {
    pen.line(side * end, 0, side * end, degrees > 0 ? -tip : tip);
  }

  const labelled = side < 0 ? "left" : "right";

  if (ladder.labels === "both" || ladder.labels === labelled) {
    pen.number(Math.abs(degrees), side * (end + LABEL), 0);
  }
};

/**
 * Put the pen on a rung, turned to it.
 * @returns Whether it is ahead
 * @hot
 */
const placeRung = (
  pen: HudPen,
  situation: HudSituation,
  bearing: number,
  elevation: number,
): boolean => {
  situation._look(bearing, elevation, offset.set(0, 0), middle);

  if (middle.z < LEAST_AHEAD) return false;

  situation._look(bearing, elevation, offset.set(BESIDE, 0), beside);
  pen.place(
    middle.x,
    middle.y,
    Math.atan2(beside.y - middle.y, beside.x - middle.x),
  );

  return true;
};

/** @hot */
const drawHorizon = (
  pen: HudPen,
  { gapRadians: gap, horizonRadians: end }: Ladder,
) => {
  pen.line(-end, 0, -gap, 0);
  pen.line(gap, 0, end, 0);
};

/**
 * The horizon and the angles above and below it, each lying where it is on the
 * world. It keeps to the flight path marker, so a glance gives the climb.
 * @param options How far apart its rungs are, their shape, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { degreesToRadians } from "@aeronautic/core";
 * import { Hud, hudPitchLadder } from "@aeronautic/hud";
 *
 * // A wide horizon, and short rungs every 10°, numbered on the left
 * const ladder = hudPitchLadder({
 *   stepRadians: degreesToRadians(10),
 *   endRadians: 0.045,
 *   horizonRadians: 0.2,
 *   labels: "left",
 * });
 * const hud = new Hud({ symbols: [ladder] });
 * ```
 */
export const hudPitchLadder = (
  options: HudPitchLadderOptions = {},
): HudSymbol => {
  const ladder = takeSettings(DEFAULTS, options);
  const step = Math.max(ladder.stepRadians, degreesToRadians(1));
  const last = Math.floor(Math.PI / 2 / step - 1e-6);
  const bounds: Bounds = { left: 0, right: 0, bottom: 0, top: 0 };
  let bearing = 0;

  /**
   * It keeps to the flight path, and to the field when that has left it: in a
   * hard pull it would go with it.
   * @hot
   */
  const readBearing = (situation: HudSituation) => {
    const isFlown = ladder.follows === "flightPath";
    const x = isFlown ? situation.flightPathX : 0;
    const y = isFlown ? situation.flightPathY : 0;

    bearing = situation._bearingOf(
      clamp(x, bounds.left, bounds.right),
      clamp(y, bounds.bottom, bounds.top),
      bearing,
    );
  };

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    readBounds(situation, ladder, bounds);
    readBearing(situation);

    // Only those the field can reach, whichever way it is rolled
    const reach = Math.max(
      situation.fieldTop,
      -situation.fieldBottom,
      situation.fieldRight,
    );
    const nearest = Math.round(situation.pitchRadians / step);
    const count = Math.ceil((reach * 1.5) / step);
    const top = Math.min(nearest + count, last);

    for (let index = Math.max(nearest - count, -last); index <= top; index++) {
      if (!placeRung(pen, situation, bearing, index * step)) continue;

      if (index === 0) {
        drawHorizon(pen, ladder);
      } else if (isClear(middle, bounds)) {
        const degrees = Math.round(radiansToDegrees(index * step));

        drawSide(pen, ladder, -1, degrees);
        drawSide(pen, ladder, 1, degrees);
      }
    }
  };

  return styledSymbol("pitchLadder", options, draw);
};
