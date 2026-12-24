// Checks every package's skills (`pnpm validate:skills`): frontmatter, size, links and packaging, with `intent validate`.
// intent would read three.js again for each package to typecheck their examples, so TypeScript is hidden from it here and it
// warns that it skipped them: `pnpm check:examples` typechecks them all at once.
import { globSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const withoutSkills = readdirSync(join(root, "packages")).filter(
  (folder) =>
    globSync(`packages/${folder}/skills/**/SKILL.md`, { cwd: root }).length ===
    0,
);

if (withoutSkills.length > 0) {
  throw new Error(
    `No skills/<name>/SKILL.md in packages/${withoutSkills.join(", packages/")}: write one, each package ships its skills.`,
  );
}

registerHooks({
  resolve: (specifier, context, nextResolve) => {
    if (/^(?:@typescript\/)?typescript/.test(specifier)) {
      // Without this code intent takes it for a broken install, and stops
      throw Object.assign(new Error("Hidden by scripts/validate-skills.mjs."), {
        code: "MODULE_NOT_FOUND",
      });
    }

    return nextResolve(specifier, context);
  },
});
process.chdir(root);

const { main } = await import(
  pathToFileURL(join(root, "node_modules/@tanstack/intent/dist/cli.mjs")).href
);

process.exitCode = await main(["validate"]);
