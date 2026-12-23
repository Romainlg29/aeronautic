import { globSync, readFileSync } from "node:fs";
import { defineConfig, type TestProjectConfiguration } from "vitest/config";

// `pnpm test`: every package's tests in one run. The files share a worker's modules, so three.js loads once a worker rather
// than once a file. `pnpm test` in a package still runs that package alone, each file apart.

/** A file that replaces modules replaces them for the whole worker, so it needs its own. */
const replacesModules = (file: string): boolean =>
  /\bvi\.(?:mock|doMock|resetModules)\b/.test(readFileSync(file, "utf8"));

const files = globSync("packages/*/test/**/*.test.{ts,tsx}");

const createProject = (isolate: boolean): TestProjectConfiguration => ({
  test: {
    name: isolate ? "isolated" : "shared",
    environment: "node",
    include: files.filter((file) => replacesModules(file) === isolate),
    isolate,
  },
});

export default defineConfig({
  test: { projects: [createProject(false), createProject(true)] },
});
