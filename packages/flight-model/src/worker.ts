import { Fleet } from "./Fleet";
import type { FromWorker, ToWorker } from "./protocol";

// The worker's end: import this in a worker's file, and nothing else
// See docs/design/flight-model.md

type Scope = {
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage: (message: FromWorker, transfer: Transferable[]) => void;
};

const scope = globalThis as unknown as Scope;

let fleet: Fleet | null = null;

scope.onmessage = ({ data }) => {
  if (data.type === "start") {
    fleet = new Fleet(data.aircraft, data.air, data.stepHertz);

    return;
  }

  if (!fleet) return;

  const { controls, output } = data;
  const began = performance.now();

  Object.assign(fleet.air, data.air);

  for (const placement of data.placements) fleet.place(placement);
  for (const loading of data.loadings) fleet.carry(loading);

  fleet.advance(data.deltaSeconds, controls, output);

  // A shared buffer is not handed over: it is already on both sides
  const transfer = [controls.buffer, output.buffer].filter(
    (buffer): buffer is ArrayBuffer => buffer instanceof ArrayBuffer,
  );

  scope.postMessage(
    {
      type: "advanced",
      controls,
      output,
      tookMilliseconds: performance.now() - began,
    },
    transfer,
  );
};
