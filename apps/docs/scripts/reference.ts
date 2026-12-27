// Writes the API reference from the packages' public entry points with the
// TypeScript compiler, so every name, signature and comment on the site is the
// one that ships. Runs before every docs build; the pages are not committed

import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  API,
  JsxEmit,
  ModuleKind,
  ModuleResolutionKind,
  ScriptTarget,
} from "typescript/sync";
import { describeExport } from "./reference/describe.ts";
import {
  type EntryPoint,
  readSections,
  REPOSITORY,
} from "./reference/entry-points.ts";
import { renderPage } from "./reference/render.ts";
import { renderRenames } from "./reference/renames.ts";

const CONTENT = fileURLToPath(new URL("../content/docs/", import.meta.url));

const MIGRATE = `${REPOSITORY}scripts/migrate/`;
const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));

const sections = readSections();
const compiler = new API();
const [project] = compiler
  .createSnapshot({
    createPrograms: [
      {
        rootFiles: sections.flatMap(({ entryPoints }) =>
          entryPoints.map(({ file }) => REPOSITORY + file),
        ),
        compilerOptions: {
          target: ScriptTarget.ESNext,
          module: ModuleKind.ESNext,
          moduleResolution: ModuleResolutionKind.Bundler,
          jsx: JsxEmit.ReactJSX,
          strict: true,
          skipLibCheck: true,
          noEmit: true,
          // The sources of the other packages, so no build is needed first
          paths: Object.fromEntries(
            sections.flatMap(({ entryPoints }) =>
              entryPoints.map(({ importPath, file }) => [
                importPath,
                [REPOSITORY + file],
              ]),
            ),
          ),
        },
      },
    ],
  })
  .getProjects();

if (project === undefined) {
  throw new Error("TypeScript made no project of the packages");
}

const { checker, program } = project;

const entriesOf = ({ file }: EntryPoint) => {
  const source = program.getSourceFile(REPOSITORY + file);
  const module = source && checker.getSymbolAtLocation(source);

  if (!module) throw new Error(`${file} exports nothing: give it an export`);

  return checker
    .getExportsOfModule(module)
    .flatMap((exported) => describeExport({ checker }, exported) ?? []);
};

/** Fails the build for what a reader would find without a word on it. */
const requireDescriptions = (
  { importPath }: EntryPoint,
  entries: ReturnType<typeof entriesOf>,
) => {
  const missing = entries
    .filter(({ description }) => description === "")
    .map(({ name }) => name);

  if (missing.length > 0) {
    throw new Error(
      `${importPath}: add a JSDoc description to ${missing.join(", ")}`,
    );
  }
};

for (const { section, entryPoints } of sections) {
  const folder = `${CONTENT}${section}/reference/`;

  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  for (const entryPoint of entryPoints) {
    const entries = entriesOf(entryPoint);

    requireDescriptions(entryPoint, entries);
    writeFileSync(
      `${folder}${entryPoint.slug}.md`,
      renderPage(entryPoint, entries),
    );
  }

  writeFileSync(
    `${folder}meta.json`,
    `${JSON.stringify({ title: "Reference", icon: "Braces", pages: [...entryPoints.map(({ slug }) => slug), "..."] }, undefined, 2)}\n`,
  );
}

// Every old name with its new one, and the script that swaps them
writeFileSync(`${CONTENT}core/reference/renamed.md`, renderRenames(MIGRATE));
cpSync(MIGRATE, `${PUBLIC}migrate`, { recursive: true });
