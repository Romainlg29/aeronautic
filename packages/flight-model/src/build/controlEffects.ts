import { shapeStation } from "@aeronautic/wing-vapor/physics";
import type { AircraftShape } from "../aircraftOptions";
import type { ControlPanel } from "../measure";
import { STRIP } from "../types";

// How much of a full pitch or roll an elevon does, as controls' mixer shares it
const ELEVON_PITCH = 0.6;

// What a hinge's gap and the boundary layer take off a control's ideal effect
const CONTROL_EFFICIENCY = 0.8;

/**
 * How much of a control's deflection the whole section feels as angle, slower
 * than sound: thin-airfoil theory's.
 * @param share The control's chord over the section's
 * @returns 0 to 1
 * @internal
 */
const controlEffect = (share: number): number => {
  const edge = Math.min(Math.max(share, 0), 1);
  const theta = Math.acos(2 * edge - 1);
  const ideal = 1 - (theta - Math.sin(theta)) / Math.PI;

  return ideal * (CONTROL_EFFICIENCY + (1 - CONTROL_EFFICIENCY) * edge ** 4);
};

/** What each kind of part does, as shares of a full turn */
type ControlGain = {
  pitch?: number;

  /** On the left; the right one goes the other way */
  roll?: number;
  yaw?: number;
  flap?: number;
};

const ELEVON_GAIN: ControlGain = {
  pitch: -ELEVON_PITCH,
  roll: 1 - ELEVON_PITCH,
};

/**
 * Trailing edge down lifts: for a nose up it goes up, for a right wing down
 * the left one's goes down. Trailing edge right pushes the tail left, against
 * the fin's normal
 */
const CONTROL_GAINS: ReadonlyMap<string, ControlGain> = new Map([
  ["elevon", ELEVON_GAIN],
  ["stabilator", ELEVON_GAIN],
  ["aileron", { roll: 1 }],
  ["elevator", { pitch: -1 }],
  ["canard", { pitch: 1 }],
  ["rudder", { yaw: -1 }],
  ["flap", { flap: 1 }],
]);

const SIDES = { left: 1, right: -1, centre: 0 } as const;

/**
 * One strip of a surface, as far as its controls are concerned
 * @internal
 */
export type StripSpan = {
  strips: Float64Array;

  /** Where it starts among them */
  at: number;
  chordMeters: number;

  /** How far out it starts and stops, metres; or up, for a fin */
  from: number;
  to: number;

  /** 1 on the right, -1 on the left, 0 on the centre line */
  side: number;
};

/**
 * Add one panel's effect to a strip.
 * @param strip The strip
 * @param panel The panel
 * @param covered How much of the strip the panel covers, 0 to 1
 */
const addControl = (
  { strips, at, chordMeters }: StripSpan,
  panel: ControlPanel,
  covered: number,
) => {
  const isWhole = panel.kind === "stabilator" || panel.kind === "canard";
  const share = isWhole
    ? 1
    : Math.min(panel.chordMeters / Math.max(chordMeters, 1e-3), 1);
  const slow = controlEffect(share) * covered * panel.throwRadians;
  const fast = share * covered * panel.throwRadians;
  const gain = CONTROL_GAINS.get(panel.kind) ?? {};

  const add = (offset: number, amount = 0) => {
    strips[at + offset] += slow * amount;
    strips[at + offset + 4] += fast * amount;
  };

  add(STRIP.pitch, gain.pitch);
  add(STRIP.roll, (gain.roll ?? 0) * SIDES[panel.side]);
  add(STRIP.yaw, gain.yaw);
  add(STRIP.flap, gain.flap);
  strips[at + STRIP.controlAt] = Math.max(1 - share / 2, 0.5);
};

/**
 * Add every panel that covers any of a strip.
 * @param strip The strip
 * @param panels The surface's moving parts
 * @internal
 */
export const addControls = (
  strip: StripSpan,
  panels: readonly ControlPanel[],
) => {
  for (const panel of panels) {
    const isOnSide =
      strip.side === 0 ||
      panel.side === "centre" ||
      strip.side === -SIDES[panel.side];
    const covered = overlap(strip.from, strip.to, panel);

    if (isOnSide && covered > 0) addControl(strip, panel, covered);
  }
};

/**
 * How much of one stretch another covers.
 * @param from The stretch
 * @param to Its end
 * @param panel What covers it
 * @returns 0 to 1
 */
const overlap = (
  from: number,
  to: number,
  panel: { from: number; to: number },
): number =>
  Math.max(Math.min(to, panel.to) - Math.max(from, panel.from), 0) /
  Math.max(to - from, 1e-6);

/**
 * Moving parts for a model that has none to find: elevons on a tailless wing,
 * or ailerons and an elevator, and a rudder on every fin.
 * @param shape The shape
 * @returns Panels a quarter of the chord deep
 * @internal
 */
export const assumedControls = ({
  wing,
  fins,
}: AircraftShape): ControlPanel[] => {
  const { semispanMeters, rootSpanMeters: rootMeters, secondary } = wing.shape;
  const panels: ControlPanel[] = [];
  const throwRadians = (25 * Math.PI) / 180;

  for (const side of ["left", "right"] as const) {
    const from = secondary ? semispanMeters * 0.55 : rootMeters;
    const to = semispanMeters * 0.95;

    panels.push({
      kind: secondary ? "aileron" : "elevon",
      side,
      from,
      to,
      chordMeters: shapeStation(wing.shape, (from + to) / 2).chordMeters * 0.25,
      throwRadians,
    });

    if (secondary) {
      panels.push({
        kind: secondary.kind === "canard" ? "canard" : "elevator",
        side,
        from: 0,
        to: secondary.semispanMeters,
        chordMeters:
          (secondary.areaSquareMeters / secondary.semispanMeters / 2) * 0.3,
        throwRadians,
      });
    }
  }

  if (fins) {
    panels.push({
      kind: "rudder",
      side: "centre",
      from: fins.rootMeters,
      to: fins.rootMeters + fins.heightMeters,
      chordMeters: ((fins.rootChordMeters + fins.tipChordMeters) / 2) * 0.28,
      throwRadians,
    });
  }

  return panels;
};
