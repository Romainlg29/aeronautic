/**
 * The renderer the canvas draws with, whichever React Three Fiber it is:
 * version 10 calls it `renderer`, and version 9 has only `gl`.
 * @param state The canvas' state
 * @returns The renderer
 * @internal
 */
export const rendererOf = (state: object): unknown => {
  const { renderer, gl } = state as { renderer?: unknown; gl?: unknown };

  return renderer ?? gl;
};
