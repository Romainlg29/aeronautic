// Applies the pending changesets (`pnpm version-packages`): each package's version and CHANGELOG.md, which changesets
// writes, then its skills' `library_version`.
import { execFileSync } from "node:child_process";
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { packagesDirectory, readManifest } from "./release/packages.mjs";

execFileSync("pnpm", ["changeset", "version"], {
  cwd: resolve(import.meta.dirname, ".."),
  stdio: "inherit",
});

for (const skill of globSync("*/skills/**/SKILL.md", {
  cwd: packagesDirectory,
})) {
  const path = join(packagesDirectory, skill);
  const { version } = readManifest(skill.split(/[\\/]/)[0]);

  writeFileSync(
    path,
    readFileSync(path, "utf8").replace(
      /library_version: ".*"/,
      `library_version: "${version}"`,
    ),
  );
}
