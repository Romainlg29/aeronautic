import { Fleet } from "./fleet";
import type { FromWorker, ToWorker } from "./protocol";

// The worker's end: import this in a worker's file, and nothing else
//
// It steps the aircraft it is started with when asked, and hands back where
// they are

type Scope = {
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage: (message: FromWorker, transfer: Transferable[]) => void;
};

const scope = globalThis as unknown as Scope;

let fleet: Fleet | null = null;

scope.onmessage = ({ data }) => {
  if (data.type === "start") {
    fleet = new Fleet(data.aircraft, data.air, data.stepHz);

    return;
  }

  if (!fleet) return;

  const { controls, output } = data;
  const began = performance.now();

  Object.assign(fleet.air, data.air);

  for (const placement of data.placements) fleet.place(placement);

  fleet.advance(data.deltaS, controls, output);

  // A shared buffer is not handed over: it is already on both sides
  const transfer = [controls.buffer, output.buffer].filter(
    (buffer): buffer is ArrayBuffer => buffer instanceof ArrayBuffer,
  );

  scope.postMessage(
    {
      type: "advanced",
      controls,
      output,
      tookMs: performance.now() - began,
    },
    transfer,
  );
};
