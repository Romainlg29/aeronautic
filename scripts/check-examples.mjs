// Typechecks the packages' examples against their source, all in one go (`pnpm check:examples`): each `@example` of the
// source and each TypeScript or JavaScript fence of the skills. A fence marked `no-check` is left out.
import {
  existsSync,
  globSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { compile } from "./examples/compile.mjs";
import { readSkillExamples, readSourceExamples } from "./examples/read.mjs";

const root = resolve(import.meta.dirname, "..");
const packages = readdirSync(join(root, "packages")).map(
  (folder) => `packages/${folder}`,
);

/** The source file behind one of a package's `exports`. */
const sourceOf = (directory, key) => {
  const name = key === "." ? "index" : key.slice(2);

  return [`${name}.ts`, `${name}.tsx`, `${name}/index.ts`, `${name}/index.tsx`]
    .map((candidate) => join(root, directory, "src", candidate))
    .find((candidate) => existsSync(candidate));
};

/** Maps each `@aeronautic/<name>[/subpath]` to its source, so the examples see the code as it is now. */
const paths = Object.fromEntries(
  packages.flatMap((directory) => {
    const manifest = JSON.parse(
      readFileSync(join(root, directory, "package.json"), "utf8"),
    );

    return Object.keys(manifest.exports).flatMap((key) => {
      const source = sourceOf(directory, key);

      return source === undefined
        ? []
        : [[`${manifest.name}${key.slice(1)}`, [source]]];
    });
  }),
);

// A skill's example is often a fragment of an app. Names it does not declare, untyped parameters and JSX without its types
// are not mistakes (the codes `intent validate` leaves out too), nor is a package only the app installs
const FRAGMENT_CODES = new Set([
  1375, 2304, 2318, 2503, 2552, 2580, 2581, 2582, 2583, 2584, 2591, 2592, 2593,
  2602, 2686, 2688, 7006, 7026, 7031, 17004, 18004,
]);
const MISSING_MODULE_CODES = new Set([2307, 2792]);

const KINDS = [
  {
    name: "source",
    label: "@example blocks",
    pattern: "src/**/*.{ts,tsx}",
    read: readSourceExamples,
    compilerOptions: { noUnusedLocals: false },
    // The tag's line, the one to open: the error's own is inside the comment
    lineOf: (example) => example.line,
  },
  {
    name: "skills",
    label: "skill examples",
    pattern: "skills/**/*.md",
    read: readSkillExamples,
    // What `intent validate` checks them with
    compilerOptions: {
      strict: false,
      strictNullChecks: true,
      noUnusedLocals: false,
      noUnusedParameters: false,
      erasableSyntaxOnly: false,
      verbatimModuleSyntax: false,
      allowJs: true,
      checkJs: true,
      jsx: "preserve",
      types: [],
    },
    isIgnored: ({ code, message }) =>
      FRAGMENT_CODES.has(code) ||
      (MISSING_MODULE_CODES.has(code) && !message.includes("'@aeronautic/")),
    lineOf: (example, line) => example.line + line - 1,
  },
];

/** Writes a kind's examples beside their package, so they import what it installs. */
const writeExamples = ({ name, pattern, read }) => {
  const origins = new Map();

  for (const directory of packages) {
    mkdirSync(join(root, directory, ".examples", name), { recursive: true });

    for (const file of globSync(`${directory}/${pattern}`, { cwd: root })) {
      for (const example of read(join(root, file))) {
        const path = `${directory}/.examples/${name}/example${origins.size}.${example.extension}`;

        writeFileSync(join(root, path), example.code);
        origins.set(path, { ...example, file: file.replaceAll("\\", "/") });
      }
    }
  }

  return origins;
};

const checkKind = async (kind) => {
  const { name, label, compilerOptions, isIgnored, lineOf } = kind;
  const origins = writeExamples(kind);

  if (origins.size === 0) {
    throw new Error(
      `No ${label} found: check their pattern in scripts/check-examples.mjs.`,
    );
  }

  const errors = await compile({
    name,
    files: [...origins.keys()],
    compilerOptions: { ...compilerOptions, paths },
    isIgnored,
  });

  return {
    summary: `${origins.size} ${label}`,
    errors: errors.map(({ path, line, code, message }) => {
      const origin = origins.get(path);
      const place =
        origin === undefined
          ? `${path}:${line}`
          : `${origin.file}:${lineOf(origin, line)}`;

      return `${place} - TS${code}: ${message}`;
    }),
  };
};

const removeExamples = () => {
  for (const directory of [".", ...packages]) {
    rmSync(join(root, directory, ".examples"), {
      recursive: true,
      force: true,
    });
  }
};

removeExamples();
mkdirSync(join(root, ".examples"));

try {
  const results = await Promise.all(KINDS.map((kind) => checkKind(kind)));
  const errors = results.flatMap((result) => result.errors);

  if (errors.length > 0) {
    console.error(errors.join("\n"));
    console.error(
      "An example does not typecheck. Fix it, or mark its fence `no-check` if it cannot compile on its own.",
    );
    process.exitCode = 1;
  } else {
    console.log(
      `${results.map(({ summary }) => summary).join(" and ")} typecheck.`,
    );
  }
} finally {
  removeExamples();
}
