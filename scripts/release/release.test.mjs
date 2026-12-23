import assert from "node:assert/strict";
import { test } from "node:test";
import { getDependencyReleaseLine, getReleaseLine } from "../changelog.mjs";
import { findVersion, readManifest, readNotes, readTag } from "./packages.mjs";
import { keepBelowOne } from "./plan.mjs";

const changelog = `# @aeronautic/core

## 0.4.0

### Minor Changes

- A new thing.

## 0.4.0-beta.1

- Its beta.

## 0.3.0

- The one before.
`;

void test("finds one version's notes, and no other's", () => {
  assert.equal(
    findVersion(changelog, "0.4.0"),
    "### Minor Changes\n\n- A new thing.",
  );
  assert.equal(findVersion(changelog, "0.4.0-beta.1"), "- Its beta.");
  assert.equal(findVersion(changelog, "0.3.0"), "- The one before.");
  assert.equal(findVersion(changelog, "0.4"), "");
});

void test("reads a tag only when it names a package at its version", () => {
  const { version } = readManifest("core");

  assert.equal(readTag(`core-v${version}`).folder, "core");
  assert.throws(() => readTag("core-v99.0.0"), /doesn't match/);
  assert.throws(() => readTag("nothing-v1.0.0"), /names no package/);
  assert.throws(() => readTag(`v${version}`), /names no package/);
});

void test("refuses a version the changelog leaves out", () => {
  assert.throws(() => readNotes("core", "99.0.0"), /says nothing under/);
});

const release = (name, type, oldVersion, newVersion) => ({
  name,
  type,
  oldVersion,
  newVersion,
  changesets: [],
});

void test("keeps a package below 1.0 when only its peer left its range", () => {
  const { releases } = keepBelowOne({
    changesets: [{ releases: [{ name: "core", type: "minor" }] }],
    releases: [
      release("core", "minor", "0.3.0", "0.4.0"),
      release("lights", "major", "0.3.1", "1.0.0"),
      release("controls", "major", "1.2.0", "2.0.0"),
    ],
  });

  assert.deepEqual(
    releases.map(({ type, newVersion }) => [type, newVersion]),
    [
      ["minor", "0.4.0"],
      ["minor", "0.4.0"],
      ["major", "2.0.0"],
    ],
  );
});

void test("gives 1.0.0 to the package whose changeset asks for it", () => {
  const { releases } = keepBelowOne({
    changesets: [{ releases: [{ name: "lights", type: "major" }] }],
    releases: [release("lights", "major", "0.3.1", "1.0.0")],
  });

  assert.equal(releases[0].newVersion, "1.0.0");
});

void test("writes a changeset as one list item", () => {
  assert.equal(
    getReleaseLine({ summary: "One line.\n\n```ts\nlights();\n```\n" }),
    "- One line.\n\n  ```ts\n  lights();\n  ```",
  );
  assert.equal(getDependencyReleaseLine([], []), "");
  assert.equal(
    getDependencyReleaseLine(
      [],
      [{ name: "@aeronautic/core", newVersion: "0.4.0" }],
    ),
    "- Needs `@aeronautic/core` 0.4.0.",
  );
});
