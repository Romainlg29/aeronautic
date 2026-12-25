import { degreesToRadians, radiansToDegrees } from "@aeronautic/core";
import { Vector2, Vector3 } from "three";
import type { HudPen } from "../HudPen";
import { type HudSituation, LADDER_MARGIN } from "../HudSituation";
import type { HudSymbol } from "./symbolTypes";

// The ladder lies on the world: each rung is where that angle is
// See docs/design/hud.md

/**
 * How a pitch ladder is drawn.
 */
export type HudPitchLadderOptions = {
  /** Between two rungs. 5° by default */
  stepRadians?: number;
};

/** A rung from the middle: where it starts and ends, and its tip */
const GAP = 0.022;
const END = 0.066;
const TIP = 0.007;
const LABEL = 0.012;
const HORIZON_END = 0.11;
const DASHES = 4;

/** Less of a rung than this ahead, 60° off, and it is not in any field */
const LEAST_AHEAD = 0.5;

/** Wings vertical, the rungs' middles run along the edge itself */
const EDGE = 0.01;

const offset = new Vector2();
const middle = new Vector3();
const beside = new Vector3();

/**
 * One side of a rung, on the pen placed and turned to it: solid above the
 * horizon, dashed below, its tip towards the horizon.
 * @hot
 */
const drawSide = (pen: HudPen, side: number, degrees: number) => {
  const tip = degrees > 0 ? -TIP : TIP;

  if (degrees > 0) {
    pen.line(side * GAP, 0, side * END, 0);
  } else {
    const dash = (END - GAP) / (DASHES * 2 - 1);

    for (let index = 0; index < DASHES; index++) {
      const from = GAP + index * 2 * dash;

      pen.line(side * from, 0, side * (from + dash), 0);
    }
  }

  pen.line(side * END, 0, side * END, tip);
  pen.number(Math.abs(degrees), side * (END + LABEL), 0);
};

/** @hot */
const isClear = ({ x, y }: Vector3, situation: HudSituation) =>
  x >= situation.fieldLeft + LADDER_MARGIN.x - EDGE &&
  x <= situation.fieldRight - LADDER_MARGIN.x + EDGE &&
  y >= situation.fieldBottom + LADDER_MARGIN.y - EDGE &&
  y <= situation.fieldTop - LADDER_MARGIN.y + EDGE;

/** @hot */
const drawRung = (
  pen: HudPen,
  situation: HudSituation,
  elevation: number,
  step: number,
) => {
  situation._look(
    situation._ladderRadians,
    elevation,
    offset.set(0, 0),
    middle,
  );

  if (middle.z < LEAST_AHEAD) return;
  if (elevation !== 0 && !isClear(middle, situation)) return;

  situation._look(
    situation._ladderRadians,
    elevation,
    offset.set(step / 2, 0),
    beside,
  );
  pen.place(
    middle.x,
    middle.y,
    Math.atan2(beside.y - middle.y, beside.x - middle.x),
  );

  const degrees = Math.round(radiansToDegrees(elevation));

  if (elevation === 0) {
    pen.line(-HORIZON_END, 0, -GAP, 0);
    pen.line(GAP, 0, HORIZON_END, 0);

    return;
  }

  drawSide(pen, -1, degrees);
  drawSide(pen, 1, degrees);
};

/**
 * The horizon and the angles above and below it, each lying where it is on the
 * world. It keeps to the flight path marker, so a glance gives the climb.
 * @param options How far apart its rungs are
 * @returns The symbol
 * @example
 * ```tsx
 * import { degreesToRadians } from "@aeronautic/core";
 * import { Hud, hudPitchLadder } from "@aeronautic/hud";
 *
 * const hud = new Hud({
 *   symbols: [hudPitchLadder({ stepRadians: degreesToRadians(10) })],
 * });
 * ```
 */
export const hudPitchLadder = ({
  stepRadians = degreesToRadians(5),
}: HudPitchLadderOptions = {}): HudSymbol => {
  const step = Math.max(stepRadians, degreesToRadians(1));
  const last = Math.floor(Math.PI / 2 / step - 1e-6);

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    // Only those the field can reach, whichever way it is rolled
    const reach = Math.max(
      situation.fieldTop,
      -situation.fieldBottom,
      situation.fieldRight,
    );
    const nearest = Math.round(situation.pitchRadians / step);
    const count = Math.ceil((reach * 1.5) / step);

    for (
      let index = Math.max(nearest - count, -last);
      index <= Math.min(nearest + count, last);
      index++
    ) {
      drawRung(pen, situation, index * step, step);
    }
  };

  return { draw };
};
