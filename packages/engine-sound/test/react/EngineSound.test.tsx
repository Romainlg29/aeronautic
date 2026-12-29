import { Flight } from "@aeronautic/core";
import { ThrustContext, type Thrust } from "@aeronautic/core/react";
import { createRoot } from "@react-three/fiber";
import { act, type ReactNode } from "react";
import { Object3D } from "three";
import { WebGPURenderer } from "three/webgpu";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EngineSound,
  EngineSoundBoom,
  EngineSoundNozzle,
  EngineSoundPropeller,
  EngineSoundRotor,
  useEngineSound,
  type EngineSoundHandle,
} from "../../src/react";
import type { MountedBlades } from "../../src/sources/MountedBlades";
import type { MountedEngine } from "../../src/sources/MountedEngine";
import { createFakeListener } from "../createFakeListener";

/** A React Three Fiber root on a canvas that draws nothing. */
const createTestRoot = async () => {
  const canvas = {
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLCanvasElement;
  const renderer = new WebGPURenderer({ canvas });

  vi.spyOn(renderer, "init").mockResolvedValue(renderer);

  const root = createRoot(canvas);

  await root.configure({
    renderer: () => renderer,
    frameloop: "never",
    size: { width: 64, height: 64, top: 0, left: 0 },
  } as never);

  return root;
};

const render = async (
  create: (sound: { current: EngineSoundHandle | null }) => ReactNode,
) => {
  const root = await createTestRoot();
  const sound: { current: EngineSoundHandle | null } = { current: null };

  await act(async () => {
    root.render(create(sound));
    await Promise.resolve();
  });

  return {
    sound: sound.current!,
    again: (next: ReactNode) =>
      act(async () => {
        root.render(next);
        await Promise.resolve();
      }),
    unmount: () =>
      act(async () => {
        root.unmount();
        await Promise.resolve();
      }),
  };
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("<EngineSound>", () => {
  it("has a fighter's two engines and its boom when it is given none", async () => {
    const { listener } = createFakeListener();
    const { sound, unmount } = await render((ref) => (
      <EngineSound ref={ref} listener={listener} />
    ));

    expect(sound._sources).toHaveLength(2);
    expect(sound._boom?.airframe.lengthMeters).toBe(15);
    expect(sound.object?.type).toBe("Group");
    expect(sound.listener).toBe(listener);
    await unmount();
    expect(sound.listener).toBeNull();
  });

  it("changes a throttle without putting the engine on again", async () => {
    const { listener } = createFakeListener();
    const flight = new Flight({ throttle: 0.2 });
    const draw = (throttle?: number) =>
      function Drawn(ref: { current: EngineSoundHandle | null }) {
        return (
          <EngineSound ref={ref} listener={listener} flight={flight}>
            <EngineSoundNozzle throttle={throttle} />
          </EngineSound>
        );
      };
    const { sound, again, unmount } = await render(draw(0.5));
    const engine = sound._sources[0] as MountedEngine;

    expect(engine.throttle).toBe(0.5);
    await again(draw()({ current: null }));
    expect(sound._sources[0]).toBe(engine);
    expect(engine.throttle).toBeTypeOf("function");
    await unmount();
  });

  it("tells its children when it plays", async () => {
    const { listener, context } = createFakeListener();
    const seen: boolean[] = [];
    const Probe = () => {
      seen.push(useEngineSound((sound) => sound.isPlaying));

      return null;
    };
    const { unmount } = await render((ref) => (
      <EngineSound ref={ref} listener={listener}>
        <Probe />
      </EngineSound>
    ));

    await act(() => context.resume());
    expect(seen).toEqual([false, true]);
    await unmount();
  });
});

describe("<EngineSoundBoom>", () => {
  it("calls the newest callback, on the boom it already has", async () => {
    const { listener } = createFakeListener();
    const first = vi.fn<() => void>();
    const second = vi.fn<() => void>();
    const draw = (onBoom: () => void) =>
      function Drawn(ref: { current: EngineSoundHandle | null }) {
        return (
          <EngineSound ref={ref} listener={listener}>
            <EngineSoundBoom lengthMeters={62} onBoom={onBoom} />
          </EngineSound>
        );
      };
    const { sound, again, unmount } = await render(draw(first));
    const boom = sound._boom;

    await again(draw(second)({ current: null }));
    expect(sound._boom).toBe(boom);
    expect(boom?.airframe.lengthMeters).toBe(62);

    boom?.onBoom?.({
      overpressurePascals: 50,
      durationSeconds: 0.1,
      delaySeconds: 1,
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
    await unmount();
    expect(sound._boom).toBeNull();
  });
});

describe("<EngineSoundNozzle>", () => {
  it("sits on the engine round it, at its throttle", async () => {
    const { listener } = createFakeListener();
    const thrust: Thrust = { anchor: new Object3D(), throttle: () => 0.7 };
    const { sound, unmount } = await render((ref) => (
      <EngineSound ref={ref} listener={listener}>
        <ThrustContext value={thrust}>
          <EngineSoundNozzle preset="airliner" />
        </ThrustContext>
      </EngineSound>
    ));
    const engine = sound._sources[0] as MountedEngine;

    expect(engine.throttle).toBe(thrust.throttle);
    // React Three Fiber puts a scene of its own between them
    expect((engine.at as Object3D).parent?.parent).toBe(thrust.anchor);
    expect(engine.params.fanBlades).toBe(24);
    await unmount();
  });
});

describe("<EngineSoundPropeller> and <EngineSoundRotor>", () => {
  it("change what they do without being put on again", async () => {
    const { listener } = createFakeListener();
    const draw = (speed?: number) =>
      function Drawn(ref: { current: EngineSoundHandle | null }) {
        return (
          <EngineSound ref={ref} listener={listener}>
            <EngineSoundPropeller rotorSpeedRadiansPerSecond={speed} />
            <EngineSoundRotor
              up={[1, 0, 0]}
              rotorSpeedRadiansPerSecond={speed}
            />
          </EngineSound>
        );
      };
    const { sound, again, unmount } = await render(draw(100));
    const sources = [...sound._sources] as MountedBlades[];

    expect(sources.map(({ rotorSpeed }) => rotorSpeed.now)).toEqual([100, 100]);
    await again(draw()({ current: null }));
    expect(sound._sources).toEqual(sources);
    expect(sources.map(({ rotorSpeed }) => rotorSpeed.now)).toEqual([262, 27]);
    await unmount();
    expect(sound._sources).toHaveLength(0);
  });
});
