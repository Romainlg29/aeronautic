import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EngineSound,
  EngineSoundAirflow,
  type EngineSoundHandle,
} from "../../src/react";
import type { MountedAirflow } from "../../src/sources/MountedAirflow";
import { createFakeListener } from "../createFakeListener";
import { render } from "./render";

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("<EngineSoundAirflow>", () => {
  it("changes what is out without being put on again", async () => {
    const { listener } = createFakeListener();
    const draw = (
      gear: number,
      ref?: { current: EngineSoundHandle | null },
    ) => (
      <EngineSound ref={ref} listener={listener}>
        <EngineSoundAirflow
          gear={gear}
          open={{ bay: gear }}
          shape={[
            { kind: "wheels", count: 2, diameterMeters: 1, with: "gear" },
            { kind: "leg", lengthMeters: 2, wheelMeters: 1, with: "bay" },
          ]}
        />
      </EngineSound>
    );
    const { sound, again, unmount } = await render((ref) => draw(0.25, ref));
    const [wind] = sound._sources as [MountedAirflow];

    expect(wind.amountOf("gear")?.now).toBe(0.25);

    await again(draw(1));
    expect(sound._sources).toEqual([wind]);
    expect(wind.amountOf("gear")?.now).toBe(1);
    expect(wind.amountOf("bay")?.now).toBe(1);

    await unmount();
  });
});
