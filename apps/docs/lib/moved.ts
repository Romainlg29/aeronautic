// Pages that moved, so links from before still land where they should

/** Sections that sat at the top of /docs/ when there was one library. */
const AFTERBURNER_SECTIONS = new Set([
  "start",
  "tutorial",
  "guides",
  "examples",
  "reference",
  "how-it-works",
]);

/** The hand-written reference pages, one generated page an import path now. */
const REFERENCE_PAGES = [
  ["afterburner", ["components"], ["helpers", "params", "profile", "quality"]],
  ["contrails", ["component"], ["dials"]],
  ["controls", ["components"], ["engine", "helpers", "parts", "rig"]],
  ["core", [], ["atmosphere", "capture", "flight", "light", "scene"]],
  ["countermeasures", ["component"], ["dials"]],
  ["flight-model", ["component"], ["aircraft", "simulation"]],
  ["lights", ["component"], ["dials"]],
  ["wing-vapor", ["component"], ["dials", "helpers"]],
] as const;

/** Whose page on takram's atmosphere is one on earthkit's now. */
const UNDER_THE_SKY = [
  "afterburner",
  "contrails",
  "core",
  "countermeasures",
  "lights",
  "wing-vapor",
];

/** Old page to new page, each as its path under /docs/. */
const MOVED = new Map<string, string>([
  ["examples/wing-vapor", "wing-vapor/examples/on-the-fighter"],
  ["examples/any-shape", "wing-vapor/examples/any-shape"],
  ...[
    "guides/radar-cross-section",
    "guides/infrared-signature",
    "examples/signatures",
  ].map((page): [string, string] => [`core/${page}`, `signatures/${page}`]),
  ...UNDER_THE_SKY.map((library): [string, string] => [
    `${library}/integrations/takram-atmosphere`,
    `${library}/integrations/earthkit-atmosphere`,
  ]),
  ...REFERENCE_PAGES.flatMap(([library, toReact, toCore]) => [
    ...toReact.map((page): [string, string] => [
      `${library}/reference/${page}`,
      `${library}/reference/react`,
    ]),
    ...toCore.map((page): [string, string] => [
      `${library}/reference/${page}`,
      `${library}/reference/core`,
    ]),
  ]),
]);

/** Every old path that has a page of its own to redirect from. */
export const movedPaths = [...MOVED.keys()].map((path) => path.split("/"));

/**
 * Where a page lives now.
 * @param slug The old page's slugs
 * @returns The page's slugs now, or nothing if it never was one
 */
export const movedTo = (slug: string[]): string[] | undefined => {
  const moved = MOVED.get(slug.join("/"));

  if (moved !== undefined) return moved.split("/");
  if (!AFTERBURNER_SECTIONS.has(slug[0] ?? "")) return undefined;

  return ["afterburner", ...slug];
};
