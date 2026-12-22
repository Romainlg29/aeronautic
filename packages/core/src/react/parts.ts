import {
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  type Context,
} from "react";

// The parts of a component, given as its children: each adds itself to its
// parent when it mounts, and takes itself away when it unmounts

/** Adds a part to its parent, and gives back how to take it away. */
export type AddPart<Part> = (part: Part) => () => void;

/**
 * The parts mounted inside a component, for its parent to draw.
 * @returns The parts in the order they mounted, and how one is added
 * @internal
 */
export const usePartList = <Part>(): [readonly Part[], AddPart<Part>] => {
  const [parts, setParts] = useState<readonly Part[]>([]);

  const add = useCallback<AddPart<Part>>((part) => {
    setParts((current) => [...current, part]);

    return () => {
      setParts((current) => current.filter((other) => other !== part));
    };
  }, []);

  return [parts, add];
};

/**
 * Add a part to the component it sits in, for as long as it is mounted.
 * @param context The parent's context, holding its `add`
 * @param names The part and its parent, for the error outside one
 * @param create Makes the part. It is made again when `key` changes
 * @param key What the part is, by value
 * @internal
 */
export const useAddedPart = <const Part>(
  context: Context<AddPart<Part> | null>,
  names: readonly [part: string, parent: string],
  create: () => NoInfer<Part>,
  key: string,
) => {
  const add = useContext(context);

  if (add === null) {
    throw new Error(`<${names[0]}> must sit inside <${names[1]}>.`);
  }

  // `create` is new every render: what is in it changes with `key` alone
  // oxlint-disable-next-line react/exhaustive-deps
  useLayoutEffect(() => add(create()), [add, key]);
};
