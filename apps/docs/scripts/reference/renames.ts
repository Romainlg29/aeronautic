import { readFileSync } from "node:fs";

/** Old name to new name, by the package it is first in. */
type Renames = Record<string, Record<string, string>>;

/** The page of every name that changed, from what the script itself reads. */
export const renderRenames = (folder: string) => {
  const renames = JSON.parse(
    readFileSync(`${folder}names.json`, "utf8"),
  ) as Renames;

  return [
    "---",
    "title: Renamed",
    'description: "Every function, component and field that changed its name, old and new."',
    "---",
    "",
    "The [upgrade guide](../../guides/upgrading/) has a script that swaps them",
    "all. A name in several packages is listed once, under the first.",
    "",
    ...Object.entries(renames).flatMap(([library, names]) => [
      `## @aeronautic/${library}`,
      "",
      "| before | now |",
      "| --- | --- |",
      ...Object.entries(names).map(
        ([before, now]) => `| \`${before}\` | \`${now}\` |`,
      ),
      "",
    ]),
  ].join("\n");
};
