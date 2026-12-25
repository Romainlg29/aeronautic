import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";

/**
 * One thing a HUD shows.
 */
export type HudSymbol = {
  /**
   * Write it, every frame. Allocate nothing here: read the situation, and use
   * the pen's own `number` rather than a string
   */
  draw: (pen: HudPen, situation: HudSituation) => void;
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
