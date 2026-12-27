// Reads the examples out of the packages: the `@example` blocks of their source, and the code fences of their skills.
import { readFileSync } from "node:fs";
import { getJSDocTags, getTextOfJSDocComment } from "typescript/ast";
import { API } from "typescript/sync";

const compiler = new API();

/** The code of an `@example`, out of its fence if it has one. */
const codeOf = (tag) => {
  const comment = getTextOfJSDocComment(tag.comment) ?? "";
  const fence = /```[^\n]*\n([\s\S]*?)```/.exec(comment);

  return (fence === null ? comment : fence[1]).trim();
};

/** Every `@example` of a file's own statements, with the line of its tag. */
export const readSourceExamples = (file) => {
  const { sourceFile: source } = compiler.createSourceFileFromFile(file);

  return source.statements.flatMap((statement) =>
    getJSDocTags(statement)
      .filter((tag) => tag.tagName.text === "example")
      .map((tag) => ({
        code: `${codeOf(tag)}\nexport {};\n`,
        extension: "tsx",
        line: source.getLineAndCharacterOfPosition(tag.getStart()).line + 1,
      })),
  );
};

const EXTENSIONS = new Map([
  ["ts", "ts"],
  ["typescript", "ts"],
  ["tsx", "tsx"],
  ["js", "js"],
  ["javascript", "js"],
  ["jsx", "jsx"],
]);

/** The code fences of a Markdown file, with the line their code starts on, except those marked `no-check`. */
export const readSkillExamples = (file) => {
  const examples = [];
  let open;

  for (const [index, line] of readFileSync(file, "utf8")
    .split(/\r?\n/)
    .entries()) {
    const [, marker, information] =
      /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line) ?? [];

    if (open === undefined) {
      if (marker !== undefined) {
        const [language, ...properties] = information.trim().split(/\s+/);

        open = { marker, language, properties, line: index + 2, code: [] };
      }
    } else if (marker?.startsWith(open.marker) && information.trim() === "") {
      const extension = EXTENSIONS.get(open.language.toLowerCase());

      if (extension !== undefined && !open.properties.includes("no-check")) {
        examples.push({
          code: open.code.join("\n"),
          extension,
          line: open.line,
        });
      }

      open = undefined;
    } else {
      open.code.push(line);
    }
  }

  if (open !== undefined) {
    throw new Error(`${file}:${open.line - 1} opens a code fence: close it.`);
  }

  return examples;
};
