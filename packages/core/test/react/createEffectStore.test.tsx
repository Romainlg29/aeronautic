import type { ReconcilerRoot } from "@react-three/fiber";
import { act, Component, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StatefulEffect } from "../../src/StatefulEffect";
import {
  createEffectStore,
  useWarnWhenInitialPropChanges,
} from "../../src/react";
import { createTestRoot } from "./createTestRoot";

type SirenState = { loudness: number; pitch: number };

class Siren extends StatefulEffect<SirenState> {
  protected _state: SirenState = { loudness: 0, pitch: 1 };

  get state() {
    return this._state;
  }

  set(change: Partial<SirenState>) {
    this._state = { ...this._state, ...change };
    this._notify();
  }
}

const { Provider, useEffectStore, useParent } = createEffectStore({
  name: "Siren",
  component: "Siren",
  hook: "useSiren",
  actions: (siren: Siren) => ({ hush: () => siren.set({ loudness: 0 }) }),
});

/** Keeps what was thrown under it, for the test to read. */
class Caught extends Component<{
  children: ReactNode;
  onError: (error: Error) => void;
}> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

let root: ReconcilerRoot<HTMLCanvasElement>;

const mount = (children: ReactNode) =>
  act(() => {
    root.render(children);

    return Promise.resolve();
  });

const messageOf = async (children: ReactNode) => {
  const onError = vi.fn<(error: Error) => void>();

  await mount(null);
  await mount(<Caught onError={onError}>{children}</Caught>);

  return onError.mock.calls[0]?.[0].message;
};

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "error").mockImplementation(() => {});

  root = await createTestRoot();
});

afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("createEffectStore", () => {
  it("gives the class, and selects its state and its actions", async () => {
    const siren = new Siren();
    const seen = vi.fn<(values: unknown[]) => void>();

    const Reader = () => {
      const instance = useEffectStore();
      const loudness = useEffectStore((state) => state.loudness);
      const hush = useEffectStore((state) => state.hush);

      seen([instance, loudness, hush]);

      return null;
    };

    siren.set({ loudness: 3 });
    await mount(
      <Provider instance={siren}>
        <Reader />
      </Provider>,
    );

    const [instance, loudness, hush] = seen.mock.lastCall![0];

    expect(instance).toBe(siren);
    expect(loudness).toBe(3);

    await act(() => Promise.resolve((hush as () => void)()));

    expect(seen.mock.lastCall![0]).toEqual([siren, 0, hush]);
  });

  it("renders only when what is selected changes", async () => {
    const siren = new Siren();
    const renders = vi.fn<() => void>();

    const Loudness = () => {
      useEffectStore((state) => state.loudness);
      renders();

      return null;
    };

    await mount(
      <Provider instance={siren}>
        <Loudness />
      </Provider>,
    );

    const before = renders.mock.calls.length;

    await act(() => Promise.resolve(siren.set({ pitch: 2 })));
    expect(renders).toHaveBeenCalledTimes(before);

    await act(() => Promise.resolve(siren.set({ loudness: 1 })));
    expect(renders.mock.calls.length).toBeGreaterThan(before);
  });

  it("names the component to put a hook or a part in", async () => {
    const Hook = () => {
      useEffectStore();

      return null;
    };
    const Part = () => {
      useParent("SirenHorn");

      return null;
    };

    expect(await messageOf(<Hook />)).toBe("useSiren: call it inside <Siren>.");
    expect(await messageOf(<Part />)).toBe(
      "<SirenHorn> must sit inside <Siren>.",
    );
  });
});

describe("useWarnWhenInitialPropChanges", () => {
  it("warns once the prop changes, not while it is equal", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const Placed = ({ initialPlace }: { initialPlace: number[] }) => {
      useWarnWhenInitialPropChanges("Placed", "initialPlace", initialPlace);

      return null;
    };

    await mount(<Placed initialPlace={[0, 1]} />);
    await mount(<Placed initialPlace={[0, 1]} />);
    expect(warn).not.toHaveBeenCalled();

    await mount(<Placed initialPlace={[0, 2]} />);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.lastCall![0]).toContain("`initialPlace` only applies");
  });
});
