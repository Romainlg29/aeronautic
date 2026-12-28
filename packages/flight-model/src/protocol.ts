import type { Air } from "./stateLayout";
import type { Loading, Placement } from "./Fleet";
import type { Aircraft } from "./types";

// What the page and the worker say to each other
// See docs/design/flight-model.md

/**
 * To the worker
 * @internal
 */
export type ToWorker =
  | {
      type: "start";
      aircraft: Aircraft[];
      air: Air;
      stepHertz: number;
    }
  | {
      type: "advance";
      deltaSeconds: number;
      air: Air;
      placements: Placement[];
      loadings: Loading[];
      controls: Float64Array;
      output: Float64Array;
    };

/**
 * And back
 * @internal
 */
export type FromWorker = {
  type: "advanced";
  controls: Float64Array;
  output: Float64Array;

  /** How long it took, milliseconds */
  tookMilliseconds: number;
};
