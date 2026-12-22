import { useContext, useMemo, type FC, type ReactNode } from "react";
import { sharedContext } from "./sharedContext";
import { useSelected } from "./useSelected";

// The hook of each component, made one way
// See docs/design/core.md

/** What a hook's selector is given: the state, the actions, the instance. */
export type EffectStoreState<
  Instance,
  Actions extends object = object,
> = (Instance extends { readonly state: infer State } ? State : object) &
  Actions & {
    /** The class the component wraps */
    instance: Instance;
  };

/** A component's hook: the instance, or what a selector picks. */
export type EffectStoreHook<Instance, State> = {
  (): Instance;
  <Selected>(selector: (state: State) => Selected): Selected;
};

type Entry<Instance, State> = {
  instance: Instance;
  read: () => State;
  subscribe: (listener: () => void) => () => void;
};

/** How a store is made. */
export type EffectStoreOptions<Instance, Actions extends object> = {
  /** What it holds, unique across the libraries */
  name: string;

  /** The component that provides it, for the errors */
  component: string;

  /** The hook that reads it, for the errors */
  hook: string;

  /** What the hook's selector may call */
  actions?: (instance: Instance) => Actions;
};

/** A component's store: its provider, its hook, and what its parts use. */
export type EffectStore<Instance, State> = {
  Provider: FC<{ instance: Instance; children?: ReactNode }>;
  useEffectStore: EffectStoreHook<Instance, State>;

  /** The instance a part belongs to, or an error naming both */
  useParent: (part: string) => Instance;

  /** The instance around it, or null for what works without one */
  useProvided: () => Instance | null;
};

const neverChanges = () => () => {};

const createEntry = <Instance extends object, Actions extends object>(
  instance: Instance,
  actions: Actions,
): Entry<Instance, EffectStoreState<Instance, Actions>> => {
  type State = EffectStoreState<Instance, Actions>;

  const stateful = instance as {
    state?: object;
    subscribe?: (listener: () => void) => () => void;
  };
  let from: object | undefined;
  let state: State | null = null;

  return {
    instance,
    read: () => {
      const next = stateful.state;

      if (state === null || next !== from) {
        from = next;
        state = { ...next, ...actions, instance } as State;
      }

      return state;
    },
    subscribe:
      stateful.subscribe === undefined
        ? neverChanges
        : (listener) => stateful.subscribe!(listener),
  };
};

/**
 * Make a component's store: a provider for the class it wraps, and the hook
 * its children read it with.
 * @param options Its names, and its actions
 * @returns The provider, the hook, and how a part finds its parent
 * @internal
 */
export const createEffectStore = <
  Instance extends object,
  Actions extends object = object,
>({
  name,
  component,
  hook,
  actions,
}: EffectStoreOptions<Instance, Actions>): EffectStore<
  Instance,
  EffectStoreState<Instance, Actions>
> => {
  type State = EffectStoreState<Instance, Actions>;

  const Context = sharedContext<Entry<Instance, State> | null>(name, null);

  const useEntry = (message: string) => {
    const entry = useContext(Context);

    if (entry === null) throw new Error(message);

    return entry;
  };

  const Provider: EffectStore<Instance, State>["Provider"] = ({
    instance,
    children,
  }) => {
    const entry = useMemo(
      () => createEntry(instance, actions?.(instance) ?? ({} as Actions)),
      [instance],
    );

    return <Context value={entry}>{children}</Context>;
  };

  const useEffectStore = (<Selected,>(
    selector?: (state: State) => Selected,
  ): Instance | Selected => {
    const entry = useEntry(`${hook}: call it inside <${component}>.`);

    return useSelected<Instance | Selected>(entry.subscribe, () =>
      selector === undefined ? entry.instance : selector(entry.read()),
    );
  }) as EffectStoreHook<Instance, State>;

  return {
    Provider,
    useEffectStore,
    useParent: (part) =>
      useEntry(`<${part}> must sit inside <${component}>.`).instance,
    useProvided: () => useContext(Context)?.instance ?? null,
  };
};
