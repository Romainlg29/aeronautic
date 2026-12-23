// How changesets writes a line of a package's CHANGELOG.md (`changelog` in .changeset/config.json): the changeset's text and a
// link to its pull request, read from the squash commit's title, so it needs no token and no network.
import { execFileSync } from "node:child_process";

const REPOSITORY = "https://github.com/Romainlg29/aeronautic";

const linkToChange = (commit) => {
  if (!commit) return "";

  const title = execFileSync(
    "git",
    ["show", "--no-patch", "--format=%s", commit],
    { encoding: "utf8" },
  ).trim();
  const pullRequest = /\(#(\d+)\)$/.exec(title)?.[1];

  return pullRequest === undefined
    ? ` ([${commit.slice(0, 7)}](${REPOSITORY}/commit/${commit}))`
    : ` ([#${pullRequest}](${REPOSITORY}/pull/${pullRequest}))`;
};

/** A changeset as a list item, its link on the first paragraph: after a code fence it would leave the block open. */
export const getReleaseLine = ({ summary, commit }) => {
  const lines = summary.trim().split(/\r?\n/);
  const paragraphEnd = lines.findIndex(
    (line, index) =>
      index > 0 && /^\s*(?:$|```|~~~|[-*+]\s|[|>#]|\d+\.\s)/.test(line),
  );
  const last = (paragraphEnd === -1 ? lines.length : paragraphEnd) - 1;

  lines[last] += linkToChange(commit);

  return `- ${lines
    .map((line, index) =>
      index === 0 || line.trim() === ""
        ? line.trimEnd()
        : `  ${line.trimEnd()}`,
    )
    .join("\n")}`;
};

export const getDependencyReleaseLine = (_changesets, dependencies) =>
  dependencies.length === 0
    ? ""
    : `- Needs ${dependencies
        .map(({ name, newVersion }) => `\`${name}\` ${newVersion}`)
        .join(" and ")}.`;
