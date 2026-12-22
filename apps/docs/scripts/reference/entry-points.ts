import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const REPOSITORY = fileURLToPath(
  new URL("../../../../", import.meta.url),
);

/** An import path an app writes, and the source it comes from. */
export type EntryPoint = {
  importPath: string;

  /** The entry's file, from the repository's root */
  file: string;

  /** The page's file name, and its title */
  slug: string;
  title: string;
  description: string;
};

/** A package, and the docs section of the same name. */
export type Section = { section: string; entryPoints: EntryPoint[] };

type PackageManifest = { name: string; exports: Record<string, unknown> };

const ABOUT = new Map([
  ["core", { title: "Core", about: "the vanilla three.js API" }],
  ["react", { title: "React", about: "the components and hooks" }],
  ["physics", { title: "Physics", about: "the formulas the effect draws" }],
  ["nodes", { title: "Nodes", about: "the TSL the effect is made of" }],
  ["worker", { title: "Worker", about: "what a worker's file imports" }],
]);

/** Where an entry's source is, by the layout every package has. */
const sourceOf = (folder: string, slug: string) => {
  const file = [
    slug === "core" ? "index.ts" : `${slug}.ts`,
    `${slug}/index.ts`,
    `${slug}/index.tsx`,
  ]
    .map((path) => `packages/${folder}/src/${path}`)
    .find((path) => existsSync(REPOSITORY + path));

  if (file === undefined) {
    throw new Error(
      `No source for ${folder}'s ./${slug}: add it to src/, or drop the export`,
    );
  }

  return file;
};

const toEntryPoint = (
  folder: string,
  name: string,
  subpath: string,
): EntryPoint => {
  const slug = subpath === "." ? "core" : subpath.slice(2);
  const { title, about } = ABOUT.get(slug) ?? { title: slug, about: slug };
  const importPath = subpath === "." ? name : `${name}/${slug}`;

  return {
    importPath,
    file: sourceOf(folder, slug),
    slug,
    title,
    description: `Everything in ${importPath}: ${about}.`,
  };
};

/** Every package's entry points, as its package.json exports them. */
export const readSections = (): Section[] =>
  readdirSync(`${REPOSITORY}packages`).map((folder) => {
    const manifest = JSON.parse(
      readFileSync(`${REPOSITORY}packages/${folder}/package.json`, "utf8"),
    ) as PackageManifest;

    return {
      section: folder,
      entryPoints: Object.keys(manifest.exports)
        .filter((subpath) => subpath !== "./package.json")
        .map((subpath) => toEntryPoint(folder, manifest.name, subpath)),
    };
  });
