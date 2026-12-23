// Typechecks a list of files in one tsrs run, and makes sure it did.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const compiler = join(root, "node_modules/tsrs/bin/tsrs");

/** Runs the compiler on a configuration and returns what it printed. */
const runCompiler = (configurationPath) =>
  new Promise((settle, fail) => {
    const child = spawn(
      process.execPath,
      [compiler, "--noEmit", "--pretty", "false", "-p", configurationPath],
      { cwd: root },
    );
    let output = "";
    const collect = (text) => {
      output += text;
    };

    child.stdout.setEncoding("utf8").on("data", collect);
    child.stderr.setEncoding("utf8").on("data", collect);
    child.on("error", fail);
    child.on("close", (status, signal) => {
      // An error in no file or in the configuration, such as a wrong option: the examples were not checked
      if (
        signal !== null ||
        /^(?:.+\.json\(\d+,\d+\): )?error TS/m.test(output)
      ) {
        fail(
          new Error(
            `tsrs could not check the examples (${signal ?? status}):\n${output}`,
          ),
        );
      } else {
        settle(output);
      }
    });
  });

const readDiagnostics = (output) =>
  [
    ...output.matchAll(
      /^(.+)\((\d+),\d+\): error TS(\d+): (.*(?:\n[ \t]+.*)*)/gm,
    ),
  ].map(([, path, line, code, message]) => ({
    path: path.replaceAll("\\", "/"),
    line: Number(line),
    code: Number(code),
    message,
  }));

/**
 * Checks `files` in one program and returns the errors in them that `isIgnored` leaves.
 * @param program Its name, the paths of its files from the root, its compiler options, and the errors to leave out
 * @returns The errors: the file's path, its line, TypeScript's code and message
 */
export const compile = async ({
  name,
  files,
  compilerOptions,
  isIgnored = () => false,
}) => {
  // A type error on purpose: tsrs stops before the types at some errors, and one that is ignored would hide all the rest
  const sentinel = `.examples/${name}-sentinel.ts`;
  const configurationPath = join(root, ".examples", `${name}.json`);

  writeFileSync(join(root, sentinel), "export const sentinel: string = 0;\n");
  writeFileSync(
    configurationPath,
    JSON.stringify({
      extends: "../tsconfig.base.json",
      compilerOptions,
      files: [sentinel, ...files].map((path) => `../${path}`),
    }),
  );

  const output = await runCompiler(configurationPath);
  const diagnostics = readDiagnostics(output);
  const errors = diagnostics.filter(
    (diagnostic) => diagnostic.path !== sentinel && !isIgnored(diagnostic),
  );

  if (
    errors.length === 0 &&
    !diagnostics.some(({ path }) => path === sentinel)
  ) {
    throw new Error(`tsrs did not reach the types of the ${name}:\n${output}`);
  }

  return errors;
};
