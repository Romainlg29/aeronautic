#!/usr/bin/env node
// Moves an app to aeronautic's current names, in place: `node rename.mjs src`.
// It reads names.json next to it, and needs nothing installed

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

const SOURCES = new Set([".js", ".jsx", ".mjs", ".mts", ".ts", ".tsx", ".vue"]);
const SKIPPED = new Set(["node_modules", "dist", "build", "out"]);

/** Too common a word to touch where it is not imported from us. */
const ONLY_IMPORTED = new Set(["deg", "to_deg"]);

/** A component, a class or a hook: an app has a `Gear` of its own, maybe. */
const COMPONENT = /^(?:use)?[A-Z][a-z]/;

const isOnlyImported = (word) =>
  ONLY_IMPORTED.has(word) || COMPONENT.test(word);

const names = new Map(
  Object.values(
    JSON.parse(readFileSync(new URL("names.json", import.meta.url), "utf8")),
  ).flatMap((renamed) => Object.entries(renamed)),
);

const sourcesIn = (path) => {
  if (!statSync(path).isDirectory()) {
    return SOURCES.has(extname(path)) ? [path] : [];
  }

  return readdirSync(path)
    .filter((name) => !SKIPPED.has(name) && !name.startsWith("."))
    .flatMap((name) => sourcesIn(join(path, name)));
};

/** Every word a file imports from our packages. */
const importedFrom = (source) =>
  new Set(
    [...source.matchAll(/import\s([^;]*?)\sfrom\s+["']@aeronautic\//g)].flatMap(
      ([, clause]) => clause.match(/\w+/g) ?? [],
    ),
  );

const renameIn = (source) => {
  const imported = importedFrom(source);

  return (
    source
      .replaceAll(
        /(@aeronautic\/(?:afterburner|wing-vapor))\/tsl\b/g,
        "$1/nodes",
      )
      // `.solid_booster` is a key with a dash now
      .replaceAll(/\.([a-z]+_[a-z]+)\b/g, (all, key) =>
        names.get(key)?.includes("-") ? `["${names.get(key)}"]` : all,
      )
      .replaceAll(/\b[A-Za-z]\w*\b/g, (word) => {
        if (isOnlyImported(word) && !imported.has(word)) return word;

        return names.get(word) ?? word;
      })
  );
};

const paths = process.argv.slice(2);

if (paths.length === 0) {
  throw new Error("Say what to rename in: node rename.mjs src");
}

const changed = paths
  .flatMap((path) => sourcesIn(path))
  .filter((file) => {
    const source = readFileSync(file, "utf8");
    const renamed = renameIn(source);

    if (renamed !== source) writeFileSync(file, renamed);

    return renamed !== source;
  });

console.log(`${changed.length} files renamed. Run your typecheck next.`);
