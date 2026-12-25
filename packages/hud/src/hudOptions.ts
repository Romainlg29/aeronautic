import {
  degreesToRadians,
  exposureEv100,
  type Chromaticity,
  type Flight,
  type SceneBackdrop,
} from "@aeronautic/core";
import type { HudSymbol } from "./symbols/symbolTypes";

/** What a HUD's numbers are in: knots and feet, or km/h and metres. */
export type HudUnits = "knots-feet" | "metric";

/**
 * What the HUD's light is like.
 */
export type HudLook = {
  /**
   * The strokes' luminance at the eye, cd/m²: the pilot's brightness knob.
   * 8200 by default, the 2400 foot-lamberts it takes to be read over a sunlit
   * cloud. At night a pilot turns it down to a few
   */
  luminanceCandelasPerSquareMeter: number;

  /**
   * The scene's value for one cd/m². `exposureEv100` gives it for a camera's
   * exposure value; by default EV100 15, a sunny day
   */
  exposure: number;

  /**
   * Its colour. By default 545 nm, the green line a HUD's phosphor and its
   * combiner are made for
   */
  chromaticity: Chromaticity;

  /** How wide a stroke is, where half as bright as its middle. 1 mrad */
  lineWidthRadians: number;

  /** How high its characters are. 10 mrad by default; 7 is the least to read */
  characterHeightRadians: number;
};

/**
 * What it is seen in: the field its optics cover, and the combiner glass, both
 * from the pilot's eye.
 */
export type HudOptics = {
  /** The total field of view: 25° by 22° by default, as an F-16's */
  horizontalFieldOfViewRadians: number;
  verticalFieldOfViewRadians: number;

  /**
   * Where the field's middle is, above the boresight. 5° below it by default,
   * so the flight path is still in it on approach
   */
  fieldElevationRadians: number;

  /**
   * How round the field's corners are. Square by default; half the field of
   * view makes it a circle, as an old HUD's one lens did
   */
  fieldCornerRadians: number;

  /** From the pilot's eye to the glass, metres */
  glassDistanceMeters: number;

  /** The glass's own size. The symbols show only through it */
  glassWidthMeters: number;
  glassHeightMeters: number;

  /** How round its corners are. Square by default; half its size, a disc */
  glassCornerMeters: number;

  /** How far its top leans back, to the pilot */
  glassTiltRadians: number;
};

/**
 * What it says, and in what.
 */
export type HudReading = {
  /** `knots-feet` by default */
  units: HudUnits;

  /**
   * Which airspeed is shown: `calibrated`, what the pitot tube gives and a
   * pilot flies by, or `true`. `calibrated` by default
   */
  airspeedReference: "calibrated" | "true";

  /**
   * Which ways are up and north where the aircraft is, in the world. +Y and
   * -Z by default; on a globe they change as it flies
   */
  worldUp: readonly [number, number, number];
  worldNorth: readonly [number, number, number];
};

/**
 * What can change as the aircraft flies. Each one left out is at its default.
 */
export type HudSettings = Partial<HudLook & HudOptics & HudReading>;

/** Which way the aircraft faces, in the group's frame. */
export type HudOrientation = {
  /** Which way the aircraft flies. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * How a HUD is set up: the settings, what it shows and what it reads.
 */
export type HudOptions = HudSettings & {
  /** What it shows. `defaultHudSymbols()` when left out */
  symbols?: readonly HudSymbol[];

  frame?: HudOrientation;

  /** The flight it shows, read every frame */
  flight?: Flight | null;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/**
 * What a HUD holds that a page may show too.
 */
export type HudState = {
  /** The most the aircraft pulled since it was last reset, g, to a tenth */
  peakLoadFactor: number;
};

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultHudSettings } from "@aeronautic/hud";
 *
 * console.log(defaultHudSettings().lineWidthRadians); // 0.001
 * ```
 */
export const defaultHudSettings = (): Required<HudSettings> => ({
  luminanceCandelasPerSquareMeter: 8200,
  exposure: exposureEv100(15),
  chromaticity: [0.2658, 0.7243],
  lineWidthRadians: 0.001,
  characterHeightRadians: 0.01,
  horizontalFieldOfViewRadians: degreesToRadians(25),
  verticalFieldOfViewRadians: degreesToRadians(22),
  fieldElevationRadians: degreesToRadians(-5),
  fieldCornerRadians: 0,
  glassDistanceMeters: 0.3,
  glassWidthMeters: 0.16,
  glassHeightMeters: 0.16,
  glassCornerMeters: 0,
  glassTiltRadians: degreesToRadians(35),
  units: "knots-feet",
  airspeedReference: "calibrated",
  worldUp: [0, 1, 0],
  worldNorth: [0, 0, -1],
});
