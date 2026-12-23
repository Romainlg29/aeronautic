// Publishes the package a release tag names, without running or installing any dependency: only `dist` comes from the build
// job, the rest from the checkout. Run by .github/workflows/release.yml; `--dry-run` publishes nothing.
//   GITHUB_REF_NAME=core-v0.5.0 node scripts/publish.mjs <built dist folder> [--dry-run]
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const packages = resolve(import.meta.dirname, "../packages");

const readManifest = (folder) =>
  JSON.parse(readFileSync(join(packages, folder, "package.json"), "utf8"));

/** The folder and manifest behind a `<package>-vX.Y.Z` tag. */
const readTag = (tag) => {
  const [, folder, version] = /^([a-z-]+)-v(\d.*)$/.exec(tag) ?? [];

  if (
    folder === undefined ||
    !existsSync(join(packages, folder, "package.json"))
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

/** Takes `dist` from the build job, which ran the dependencies' code: files only, so no link reaches outside it. */
const takeBuilt = (source, directory) => {
  const linked = readdirSync(source, {
    recursive: true,
    withFileTypes: true,
  }).find((entry) => !entry.isFile() && !entry.isDirectory());

  if (!lstatSync(source).isDirectory() || linked !== undefined) {
    throw new Error(`${source} must be a folder that holds only files.`);
  }
  if (!existsSync(join(source, "index.js"))) {
    throw new Error(`${source} has no index.js: upload the package's dist.`);
  }

  rmSync(join(directory, "dist"), { recursive: true, force: true });
  cpSync(source, join(directory, "dist"), { recursive: true });
};

/** Writes `workspace:^` as a caret on the version the package is at, as pnpm does when it packs. */
const resolveWorkspace = (dependencies) =>
  Object.fromEntries(
    Object.entries(dependencies).map(([name, range]) => {
      if (!range.startsWith("workspace:")) return [name, range];
      if (range !== "workspace:^") {
        throw new Error(`${name} is ${range}: only workspace:^ is published.`);
      }

      return [name, `^${readManifest(name.split("/")[1]).version}`];
    }),
  );

/** What an install needs: no scripts, no dev dependencies, no workspace versions. */
const installable = ({
  scripts: _scripts,
  devDependencies: _devDependencies,
  ...manifest
}) => {
  for (const field of ["dependencies", "peerDependencies"]) {
    if (manifest[field] !== undefined) {
      manifest[field] = resolveWorkspace(manifest[field]);
    }
  }

  return manifest;
};

const [built, ...flags] = process.argv.slice(2);
const { folder, manifest } = readTag(process.env.GITHUB_REF_NAME ?? "");
const directory = join(packages, folder);
const published = `${JSON.stringify(installable(manifest), null, 2)}\n`;

takeBuilt(resolve(built), directory);
writeFileSync(join(directory, "package.json"), published);
console.log(published);

if (process.env.GITHUB_OUTPUT !== undefined) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `package=${folder}\nversion=${manifest.version}\n`,
  );
}

execFileSync(
  "npm",
  [
    "publish",
    "--access",
    "public",
    "--ignore-scripts",
    ...(flags.includes("--dry-run") ? ["--dry-run"] : ["--provenance"]),
  ],
  { cwd: directory, stdio: "inherit" },
);
