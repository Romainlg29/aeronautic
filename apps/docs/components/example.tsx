import { ServerCodeBlock } from "fumadocs-ui/components/codeblock.rsc";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { FC } from "react";
import { ExampleFrame } from "./example-frame";
import type { ExampleName } from "./live";

const EXAMPLES = join(process.cwd(), "examples");
const EXTENSIONS = [".tsx", ".ts"];

type ExampleFile = { file: string; code: string };

/** A file of examples/, exactly as it is, or nothing if there is none. */
const readExample = async (file: string): Promise<ExampleFile | undefined> => {
  try {
    return { file, code: await readFile(join(EXAMPLES, file), "utf8") };
  } catch {
    return undefined;
  }
};

/** The file a relative import of an example names, whatever its extension. */
const readImport = async (from: string, path: string) => {
  const base = join(dirname(from), path);
  const found = await Promise.all(
    EXTENSIONS.map((extension) => readExample(`${base}${extension}`)),
  );

  return found.find((file) => file !== undefined);
};

/** Every relative import of a file, in order. */
const importsOf = ({ code }: ExampleFile) =>
  [...code.matchAll(/from "(\.[^"]+)"/g)].flatMap(([, path]) => path ?? []);

/**
 * An example and what it is made of: its own file, then every file of
 * examples/ that it reaches, each once.
 */
const readTogether = async (file: string) => {
  const files = new Map<string, ExampleFile>();
  const visit = async (found: ExampleFile | undefined): Promise<void> => {
    if (!found || files.has(found.file)) return;

    files.set(found.file, found);

    for (const path of importsOf(found)) {
      await visit(await readImport(found.file, path));
    }
  };

  await visit(await readExample(file));

  return [...files.values()];
};

/** A live example, with its own source, and what it imports, a tab away. */
export const Example: FC<{ name: ExampleName }> = async ({ name }) => {
  const files = await readTogether(`${name}.tsx`);

  return (
    <ExampleFrame
      name={name}
      sources={files.map(({ file, code }) => ({
        file,
        block: (
          <ServerCodeBlock
            code={code}
            lang="tsx"
            codeblock={{ className: "my-0 rounded-none border-0" }}
          />
        ),
      }))}
    />
  );
};

/** One file of examples/, highlighted. */
export const Source: FC<{ file: string }> = async ({ file }) => {
  const found = await readExample(file);

  if (!found) throw new Error(`No ${file} in examples/: fix the page's file`);

  return (
    <ServerCodeBlock code={found.code} lang="tsx" codeblock={{ title: file }} />
  );
};
