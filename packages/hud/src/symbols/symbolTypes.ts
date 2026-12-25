import type { Chromaticity } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";

/** What the symbols a HUD shows by default are called. */
export type HudSymbolName =
  | "boresight"
  | "pitchLadder"
  | "flightPathMarker"
  | "airspeed"
  | "altitude"
  | "heading"
  | "bank"
  | "angleOfAttack"
  | HudReadoutName;

/** The readouts that need no `value`: their name says what they read. */
export type HudReadoutName =
  | "loadFactor"
  | "peakLoadFactor"
  | "mach"
  | "angleOfAttackReadout";

/**
 * What every symbol can be given, whichever it is.
 */
export type HudStyle = {
  /**
   * What it is called. It takes the place of the default symbol of that name.
   * Ours have theirs already; one of your own needs none
   */
  name?: HudSymbolName | (string & Record<never, never>);

  /**
   * Whether it shows. A function is asked every frame, so a symbol can wait
   * for the gear, or flash. Allocate nothing in it
   */
  visible?: boolean | ((situation: HudSituation) => boolean);

  /** Its size, over its own: 1 by default. What lies on the world stays there */
  scale?: number;

  /** Its colour. The HUD's by default */
  chromaticity?: Chromaticity;

  /** Its luminance, over the HUD's: 1 by default */
  brightness?: number;

  /** How wide its strokes are, over the HUD's: 1 by default */
  lineWidthScale?: number;

  /** How high its characters are, before `scale`. The HUD's by default */
  characterHeightRadians?: number;
};

/**
 * One thing a HUD shows. Its style is read every frame, so without React it
 * can be changed on the symbol itself.
 */
export type HudSymbol = HudStyle & {
  /**
   * Write it, every frame. Allocate nothing here: read the situation, and use
   * the pen's own `number` rather than a string
   */
  draw: (pen: HudPen, situation: HudSituation) => void;

  /** Whether one of the same name takes its place, as the defaults' do */
  isDefault?: boolean;
};

/** A symbol once it is on the HUD. */
export type MountedSymbol = {
  /** Take it off */
  remove: () => void;
};

/**
 * Where a symbol that does not lie on the world is.
 */
export type HudPlacement = {
  /** Right of the middle of the field and above it, radians */
  position?: readonly [number, number];
};

/**
 * A symbol of ours: what it was given of a style, and what draws it.
 * @internal
 */
export const styledSymbol = (
  name: HudStyle["name"],
  style: HudStyle,
  draw: HudSymbol["draw"],
): HudSymbol => ({
  name: style.name ?? name,
  visible: style.visible,
  scale: style.scale,
  chromaticity: style.chromaticity,
  brightness: style.brightness,
  lineWidthScale: style.lineWidthScale,
  characterHeightRadians: style.characterHeightRadians,
  draw,
});
