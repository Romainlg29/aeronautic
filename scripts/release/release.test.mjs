import assert from "node:assert/strict";
import { test } from "node:test";
import { getDependencyReleaseLine, getReleaseLine } from "../changelog.mjs";
import {
  distributionTag,
  findVersion,
  readManifest,
  readNotes,
  readTag,
} from "./packages.mjs";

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

void test("publishes a prerelease under its own npm tag", () => {
  assert.equal(distributionTag("1.0.0-beta.0"), "beta");
  assert.equal(distributionTag("1.0.0-alpha.12"), "alpha");
  assert.equal(distributionTag("1.0.0"), "latest");
  assert.throws(() => distributionTag("1.0.0-0"), /names no npm tag/);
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
