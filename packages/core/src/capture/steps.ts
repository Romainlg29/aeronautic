/**
 * How many triangles one step of the work takes: a millisecond or two.
 * @internal
 */
export const SLICE_TRIANGLES = 4096;

/**
 * Run steps to the end at once.
 * @param steps The steps
 * @returns What they return
 * @example
 * ```tsx
 * import { run, captureViewSteps } from "@aeronautic/core";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const views = run(captureViewSteps(model));
 *
 * console.log(views.top.width, "pixels wide");
 * ```
 */
export const run = <Result>(steps: Generator<void, Result>): Result => {
  for (;;) {
    const next = steps.next();

    if (next.done === true) {
      return next.value;
    }
  }
};

/**
 * Run steps a few milliseconds at a time, handing the thread back between,
 * so the frames keep coming while they work.
 * @param steps The steps
 * @param budgetMilliseconds How long each turn may take
 * @param signal Stops it, rejecting with the signal's reason
 * @returns What they return
 * @example
 * ```tsx
 * import { runAsync, captureViewSteps } from "@aeronautic/core";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const views = await runAsync(captureViewSteps(model), 4);
 *
 * console.log(views.top.width, "pixels wide");
 * ```
 */
export const runAsync = async <Result>(
  steps: Generator<void, Result>,
  budgetMilliseconds = 6,
  signal?: AbortSignal,
): Promise<Result> => {
  for (;;) {
    const start = performance.now();

    while (performance.now() - start < budgetMilliseconds) {
      const next = steps.next();

      if (next.done === true) {
        return next.value;
      }
    }

    signal?.throwIfAborted();

    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });

    signal?.throwIfAborted();
  }
};
