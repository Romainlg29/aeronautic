import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PACKAGES = new URL("../../packages/", import.meta.url);

type Manifest = { name: string; exports: Record<string, unknown> };

/** The source of an entry: the folders hold an index, `react` one in TSX. */
const sourceOf = (entry: string): string => {
  if (entry === ".") return "index.ts";
  if (entry === "./react") return "react/index.tsx";
  if (entry === "./nodes") return "nodes/index.ts";

  return `${entry.slice(2)}.ts`;
};

/**
 * Every entry of our packages at its source, so the playground runs the code
 * in the tree with no build.
 * @returns Vite's aliases
 */
export const packageSources = () =>
  readdirSync(PACKAGES).flatMap((folder) => {
    const manifest = JSON.parse(
      readFileSync(new URL(`${folder}/package.json`, PACKAGES), "utf8"),
    ) as Manifest;

    return Object.keys(manifest.exports)
      .filter((entry) => entry !== "./package.json")
      .map((entry) => ({
        find: new RegExp(`^${manifest.name}${entry.slice(1)}$`),
        replacement: fileURLToPath(
          new URL(`${folder}/src/${sourceOf(entry)}`, PACKAGES),
        ),
      }));
  });
