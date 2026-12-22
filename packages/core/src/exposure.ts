// How bright the scene's numbers are
// See docs/design/core.md

/**
 * The scene's value for 1 cd/m², at a camera's exposure value.
 * @param ev100 The exposure value at ISO 100: 15 a sunny day, 2 to 3 a
 *   floodlit night
 * @returns Scene units per cd/m²
 * @example
 * ```tsx
 * import { exposureEv100 } from "@aeronautic/core";
 *
 * const exposure = exposureEv100(12);
 *
 * console.log(exposure);
 * ```
 */
export const exposureEv100 = (ev100: number): number => 1 / (1.2 * 2 ** ev100);
