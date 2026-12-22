import {
  type ComponentType,
  createElement,
  type FC,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ControlsHostContext } from "@/examples/shared/controls-host";
import { type CatalogEntry, entryAt, entryHref } from "./catalog";
import { type Navigation, NavigationContext } from "./navigation";
import { Sidebar } from "./Sidebar";

type ExampleModule = { default: ComponentType };

/** The docs' examples, by name, each loaded when it is opened. */
const examples = new Map(
  Object.entries(
    import.meta.glob<ExampleModule>("../../../docs/examples/*.tsx"),
  ).map(([path, load]) => [
    path.replace(/^.*\//, "").replace(".tsx", ""),
    lazy(load),
  ]),
);

const exampleOf = ({ name }: CatalogEntry) => {
  const example = examples.get(name);

  if (!example) throw new Error(`Add ${name}.tsx to the docs' examples`);

  return example;
};

/** An example full window, its controls handed to the sidebar over it. */
const OpenExample: FC<{ entry: CatalogEntry }> = ({ entry }) => {
  // Outlives the sidebar's list, so a filter that hides it resets nothing
  const [host] = useState(() => document.createElement("div"));

  useEffect(() => {
    document.title = `${entry.title} · aeronautic playground`;
  }, [entry]);

  return (
    <main className="gallery">
      <Suspense
        fallback={<div className="example example-fallback">Starting…</div>}
      >
        <ControlsHostContext value={host}>
          {createElement(exampleOf(entry))}
        </ControlsHostContext>
      </Suspense>
      <Sidebar controls={host} />
    </main>
  );
};

/**
 * The docs' examples as one page: the sidebar opens another in place, under an
 * address of its own, and it mounts with a canvas of its own.
 */
export const Gallery: FC = () => {
  const [current, setCurrent] = useState(() => entryAt(location.search));

  useEffect(() => {
    const follow = () => setCurrent(entryAt(location.search));

    addEventListener("popstate", follow);

    return () => removeEventListener("popstate", follow);
  }, []);

  const navigation = useMemo<Navigation>(
    () => ({
      current,
      open: (entry) => {
        if (entry === current) return;

        history.pushState(null, "", entryHref(entry));
        setCurrent(entry);
      },
    }),
    [current],
  );

  return (
    <NavigationContext value={navigation}>
      <OpenExample key={current.name} entry={current} />
    </NavigationContext>
  );
};
