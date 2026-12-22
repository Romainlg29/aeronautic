import type { Entry, Field, Kind } from "./describe.ts";
import type { EntryPoint } from "./entry-points.ts";

/** Each kind's heading, in the page's order. */
const HEADINGS: [Kind, string][] = [
  ["Component", "Components"],
  ["Hook", "Hooks"],
  ["Class", "Classes"],
  ["Function", "Functions"],
  ["Constant", "Constants"],
  ["Type", "Types"],
];

/** A comment's lines as one table cell. */
const cell = (text: string) =>
  text.replaceAll(/\s*\n\s*/g, " ").replaceAll("|", "\\|");

const fieldTable = (fields: Field[]) =>
  fields.length === 0
    ? []
    : [
        "| name | type | what it is |",
        "| --- | --- | --- |",
        ...fields.map(
          ({ name, type, description }) =>
            `| \`${name}\` | \`${cell(type)}\` | ${cell(description)} |`,
        ),
        "",
      ];

const parameterList = ({ parameters, returns }: Entry) => {
  const lines = parameters.map(
    ({ name, description }) => `- \`${name}\`: ${cell(description)}`,
  );

  if (returns !== "") lines.push(`- Returns: ${cell(returns)}`);

  return lines.length > 0 ? [...lines, ""] : [];
};

const entryLines = (entry: Entry) => [
  `### ${entry.name}`,
  "",
  ...(entry.description === "" ? [] : [entry.description, ""]),
  ...(entry.signature === "" ? [] : ["```ts", entry.signature, "```", ""]),
  ...parameterList(entry),
  ...fieldTable(entry.fields),
  ...entry.examples.flatMap((example) => [example, ""]),
  `[Source](${entry.sourceLink})`,
  "",
];

/** An entry point's page: every export, by kind and by name. */
export const renderPage = (entryPoint: EntryPoint, entries: Entry[]) => {
  const sorted = entries.toSorted((left, right) =>
    left.name.localeCompare(right.name),
  );

  return [
    "---",
    `title: ${entryPoint.title}`,
    `description: ${JSON.stringify(entryPoint.description)}`,
    "---",
    "",
    `Import from \`${entryPoint.importPath}\`.`,
    "",
    ...HEADINGS.flatMap(([kind, heading]) => {
      const ofKind = sorted.filter((entry) => entry.kind === kind);

      return ofKind.length === 0
        ? []
        : [`## ${heading}`, "", ...ofKind.flatMap((item) => entryLines(item))];
    }),
  ].join("\n");
};
