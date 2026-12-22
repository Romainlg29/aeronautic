import { getScheduler } from "@react-three/fiber";
import { afterEach, describe, expect, it } from "vitest";
import { frame_order } from "./frame-order";

// Run by v10's own scheduler, so what is tested is the order frames get

const unregister: (() => void)[] = [];

afterEach(() => {
  for (const undo of unregister.splice(0)) undo();
});

/**
 * Step one frame with a callback at each priority.
 * @param priorities The priorities, in the order they are registered
 * @returns The priorities, in the order they ran
 */
const run_frame = (priorities: number[]): number[] => {
  const scheduler = getScheduler();
  const ran: number[] = [];

  unregister.push(scheduler.registerRoot("test"));

  for (const priority of priorities) {
    unregister.push(
      scheduler.register(() => void ran.push(priority), {
        rootId: "test",
        ...frame_order(priority),
      }),
    );
  }

  scheduler.step(0);

  return ran;
};

describe("frame_order", () => {
  it("runs the lowest first on v10, as v9 does", () => {
    expect(run_frame([1, 0, -1, 2, -5])).toEqual([-5, -1, 0, 1, 2]);
  });

  it("takes over rendering above 0 only", () => {
    expect(frame_order(1).phase).toBe("render");
    expect(frame_order(0).phase).toBe("update");
    expect(frame_order(-1).phase).toBe("update");
  });
});
