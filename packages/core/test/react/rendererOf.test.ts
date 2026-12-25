import { describe, expect, it, vi } from "vitest";
import { rendererOf } from "../../src/react/rendererOf";

describe("rendererOf", () => {
  it("leaves v10's deprecated `gl` unread, which logs a notice", () => {
    const renderer = {};
    const readGl = vi.fn(() => renderer);
    const state = {
      renderer,
      get gl() {
        return readGl();
      },
    };

    expect(rendererOf(state)).toBe(renderer);
    expect(readGl).not.toHaveBeenCalled();
  });

  it("reads `gl` on v9, which has no `renderer`", () => {
    const gl = {};

    expect(rendererOf({ gl })).toBe(gl);
  });
});
