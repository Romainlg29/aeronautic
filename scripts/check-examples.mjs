// Typechecks every `@example` block of a package's exports against the workspace's source.
// Run from a package, as `pnpm check:examples` does. The block is the code, and imports what it uses.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";

const packageDirectory = process.cwd();
const workspaceDirectory = resolve(packageDirectory, "../..");
const examplesDirectory = join(packageDirectory, ".examples");
const require = createRequire(join(packageDirectory, "package.json"));
const ts = require("typescript");
// Checks many times faster than TypeScript 6, which still parses the comments: tsrs has no such API
const compiler = join(workspaceDirectory, "node_modules/tsrs/bin/tsrs");

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

/** The source file behind one of a package's `exports`. */
const sourceOf = (directory, key) => {
  const name = key === "." ? "index" : key.slice(2);

  return [`${name}.ts`, `${name}.tsx`, `${name}/index.ts`, `${name}/index.tsx`]
    .map((candidate) => join(directory, "src", candidate))
    .find((candidate) => existsSync(candidate));
};

/** Maps each `@aeronautic/<name>[/subpath]` to its source, so the examples see the code as it is now. */
const workspacePaths = () => {
  const paths = new Map();
  const packages = join(workspaceDirectory, "packages");

  for (const entry of readdirSync(packages)) {
    const directory = join(packages, entry);
    const manifest = readJson(join(directory, "package.json"));

    for (const key of Object.keys(manifest.exports)) {
      const source = sourceOf(directory, key);

      if (source !== undefined) {
        paths.set(`${manifest.name}${key.slice(1)}`, [source]);
      }
    }
  }

  return paths;
};

const sourceFiles = readdirSync(join(packageDirectory, "src"), {
  recursive: true,
})
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => join(packageDirectory, "src", name));

/** The code of an example, out of its fence. */
const exampleText = (tag) => {
  const comment =
    typeof tag.comment === "string"
      ? tag.comment
      : (tag.comment ?? []).map(({ text }) => text).join("");
  const fence = /```[^\n]*\n([\s\S]*?)```/.exec(comment);

  return (fence === null ? comment : fence[1]).trim();
};

/** Every example of a file's own statements, with where it is written. */
const examplesOf = (file) => {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );

  return source.statements.flatMap((statement) =>
    ts
      .getJSDocTags(statement)
      .filter((tag) => tag.tagName.text === "example")
      .map((tag) => {
        const { line } = source.getLineAndCharacterOfPosition(tag.getStart());

        return {
          code: exampleText(tag),
          origin: `${relative(workspaceDirectory, file)}:${line + 1}`,
        };
      }),
  );
};

const writeExamples = (examples) => {
  rmSync(examplesDirectory, { recursive: true, force: true });
  mkdirSync(examplesDirectory);

  examples.forEach(({ code }, index) => {
    writeFileSync(
      join(examplesDirectory, `example${index}.tsx`),
      `${code}\nexport {};\n`,
    );
  });

  writeFileSync(
    join(examplesDirectory, "tsconfig.json"),
    JSON.stringify({
      extends: "../tsconfig.json",
      compilerOptions: {
        noEmit: true,
        jsx: "react-jsx",
        noUnusedLocals: false,
        paths: Object.fromEntries(workspacePaths()),
      },
      include: ["./*.tsx"],
    }),
  );
};

const examples = sourceFiles.flatMap((file) => examplesOf(file));

writeExamples(examples);

const { status, stdout, stderr } = spawnSync(
  process.execPath,
  [compiler, "-p", examplesDirectory],
  { encoding: "utf8" },
);

rmSync(examplesDirectory, { recursive: true, force: true });

if (status !== 0) {
  console.error(
    (stdout + stderr).replaceAll(
      /\S*example(\d+)\.tsx/g,
      (_match, index) => examples[Number(index)].origin,
    ),
  );
  console.error("An @example does not typecheck. Fix the example.");
  process.exit(1);
}

console.log(`${examples.length} @example blocks typecheck.`);
