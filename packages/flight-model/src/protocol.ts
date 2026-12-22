import type { Air } from "./dynamics";
import type { Placement } from "./fleet";
import type { Aircraft } from "./types";

// What the page and the worker say to each other
//
// One message a frame each way at most. The numbers are in two buffers, the
// controls and the output. Where the page is cross-origin isolated they are
// shared, and only the message goes across; elsewhere they are handed over,
// not copied, and handed back with the answer. Either way the page never
// touches them while the worker has them: it asks for the next frame only
// once the last is back

/** To the worker */
export type ToWorker =
  | {
      type: "start";
      aircraft: Aircraft[];
      air: Air;
      stepHz: number;
    }
  | {
      type: "advance";
      deltaS: number;
      air: Air;
      placements: Placement[];
      controls: Float64Array;
      output: Float64Array;
    };

/** And back */
export type FromWorker = {
  type: "advanced";
  controls: Float64Array;
  output: Float64Array;

  /** How long it took, milliseconds */
  tookMs: number;
};
