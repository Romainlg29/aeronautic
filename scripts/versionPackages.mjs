// Applies the pending changesets (`pnpm version-packages`): each package's version, its CHANGELOG.md and its skills'
// `library_version`.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import applyReleasePlan from "@changesets/apply-release-plan";
import { read as readConfig } from "@changesets/config";
import getReleasePlan from "@changesets/get-release-plan";
import { getPackages } from "@manypkg/get-packages";
import { keepBelowOne } from "./release/plan.mjs";

const root = resolve(import.meta.dirname, "..");
const packages = await getPackages(root);
const plan = keepBelowOne(await getReleasePlan(root));

if (plan.changesets.length === 0) {
  throw new Error("No changeset is pending: add one with `pnpm changeset`.");
}

const directories = new Map(
  packages.packages.map(({ dir, packageJson }) => [packageJson.name, dir]),
);

await applyReleasePlan(plan, packages, await readConfig(root, packages));

for (const { name, oldVersion, newVersion, type } of plan.releases) {
  if (type === "none") continue;

  const directory = directories.get(name);

  for (const skill of globSync("skills/**/SKILL.md", { cwd: directory })) {
    const path = join(directory, skill);

    writeFileSync(
      path,
      readFileSync(path, "utf8").replace(
        `library_version: "${oldVersion}"`,
        `library_version: "${newVersion}"`,
      ),
    );
  }

  console.log(`${basename(directory)}: ${oldVersion} to ${newVersion}`);
}
