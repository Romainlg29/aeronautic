// What the release scripts read of the packages: the one a tag names, and what its changelog says of a version.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const packagesDirectory = resolve(import.meta.dirname, "../../packages");

export const readManifest = (folder) =>
  JSON.parse(
    readFileSync(join(packagesDirectory, folder, "package.json"), "utf8"),
  );

/** The folder and manifest behind a `<package>-vX.Y.Z` tag. */
export const readTag = (tag) => {
  const [, folder, version] = /^([a-z-]+)-v(\d.*)$/.exec(tag) ?? [];

  if (
    folder === undefined ||
    !existsSync(join(packagesDirectory, folder, "package.json"))
  ) {
    throw new Error(
      `Tag ${tag} names no package: use <folder in packages/>-vX.Y.Z.`,
    );
  }

  const manifest = readManifest(folder);

  if (manifest.version !== version) {
    throw new Error(
      `Tag ${tag} doesn't match ${folder}'s version ${manifest.version}: tag the commit that bumps it.`,
    );
  }

  return { folder, manifest };
};

/** The npm tag a version goes under: `beta` for `1.0.0-beta.0`, so a plain install doesn't get it, `latest` for `1.0.0`. */
export const distributionTag = (version) => {
  if (!version.includes("-")) return "latest";

  const [, name] = /^[\d.]+-([a-z]+)\.\d+$/.exec(version) ?? [];

  if (name === undefined) {
    throw new Error(
      `Version ${version} names no npm tag: use one like 1.0.0-beta.0.`,
    );
  }

  return name;
};

/** What a changelog says under `## <version>`, without the heading. Empty when it has no such version. */
export const findVersion = (changelog, version) => {
  const lines = changelog.split(/\r?\n/);
  const start = lines.indexOf(`## ${version}`);

  if (start === -1) return "";

  const end = lines.findIndex(
    (line, index) => index > start && line.startsWith("## "),
  );

  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join("\n")
    .trim();
};

/** The notes of the version a package is at. */
export const readNotes = (folder, version) => {
  const path = join(packagesDirectory, folder, "CHANGELOG.md");
  const notes = existsSync(path)
    ? findVersion(readFileSync(path, "utf8"), version)
    : "";

  if (notes === "") {
    throw new Error(
      `packages/${folder}/CHANGELOG.md says nothing under "## ${version}": run \`pnpm version-packages\`, or write it.`,
    );
  }

  return notes;
};
