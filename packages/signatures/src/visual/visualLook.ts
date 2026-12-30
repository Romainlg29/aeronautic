const { max } = Math;

/** A lamp alone has no outline, and no eye tells this from one, m² */
const LEAST_OUTLINE = 1e-3;

/** Darker than this the sky no longer matters to the eye, cd/m² */
const DARKEST_NITS = 1e-5;

/**
 * How an aircraft looks from one side, before the air between has taken its
 * part.
 */
export type VisualLook = {
  /** How large its outline is */
  squareMeters: number;

  /**
   * How much more light it sends than what it hides. Below 0 it is the darker
   * one. Add its lamps' candelas to it
   */
  candelas: number;

  /** How bright what is behind it is, cd/m² */
  backgroundNits: number;
};

/**
 * Its outline, and no less than a lamp's.
 * @internal
 * @hot
 */
export const outlineOf = (look: Readonly<VisualLook>): number =>
  max(look.squareMeters, LEAST_OUTLINE);

/**
 * What is behind it, and no darker than the eye can tell.
 * @internal
 * @hot
 */
export const nitsBehind = (look: Readonly<VisualLook>): number =>
  max(look.backgroundNits, DARKEST_NITS);

/**
 * How much brighter an aircraft is than what is behind it, over that.
 * @param look How it looks, from `VisualSignature.look`
 * @returns -1 when it is black, 0 when it blends in, above 0 when it is bright
 * @example
 * ```ts
 * import { visualContrast } from "@aeronautic/signatures";
 *
 * // Half as bright as the sky behind it
 * visualContrast({
 *   squareMeters: 40,
 *   candelas: -100_000,
 *   backgroundNits: 5_000,
 * }); // -0.5
 * ```
 * @hot
 */
export const visualContrast = (look: Readonly<VisualLook>): number =>
  look.candelas / (outlineOf(look) * nitsBehind(look));
