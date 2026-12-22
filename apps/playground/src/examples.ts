import { type ComponentType, lazy } from "react";

type ExampleModule = { default: ComponentType };

/** The docs' examples, by name, each loaded when it is opened. */
const examples = new Map(
  Object.entries(
    import.meta.glob<ExampleModule>("../../docs/examples/*.tsx"),
  ).map(([path, load]) => [
    path.replace(/^.*\//, "").replace(".tsx", ""),
    lazy(load),
  ]),
);

/** The sidebar's groups: a package, and its examples in reading order. */
export const GROUPS = [
  {
    title: "afterburner",
    names: [
      "basic-jet",
      "presets-gallery",
      "on-a-model",
      "nozzle-shapes",
      "throttle-ref",
      "altitude-sweep",
      "rocket-mix",
      "atmosphere-plume",
    ],
  },
  {
    title: "wing-vapor",
    names: ["wing-vapor", "any-shape", "atmosphere-vapor"],
  },
  { title: "contrails", names: ["contrails", "atmosphere-contrails"] },
  { title: "lights", names: ["lights", "atmosphere-lights"] },
  {
    title: "countermeasures",
    names: [
      "countermeasures",
      "chaff-in-the-sun",
      "countermeasures-altitude",
      "atmosphere-countermeasures",
    ],
  },
  { title: "controls", names: ["the-controls", "thrust-vectoring"] },
  { title: "flight-model", names: ["fly-the-fighter"] },
  { title: "core", names: ["one-flight"] },
] as const;

export const FIRST_EXAMPLE = "one-flight";

/**
 * An example's component.
 * @param name Its file's name
 * @returns It, or the first example when there is none by that name
 */
export const exampleNamed = (name: string) => {
  const example = examples.get(name) ?? examples.get(FIRST_EXAMPLE);

  if (!example) {
    throw new Error(`Add ${FIRST_EXAMPLE}.tsx to the docs' examples`);
  }

  return example;
};

/**
 * An example's name as a title.
 * @param name Its file's name
 * @returns The title: "Basic jet"
 */
export const titleOf = (name: string): string => {
  const words = name.replaceAll("-", " ");

  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
};
