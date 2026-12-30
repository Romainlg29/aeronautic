# Releasing

Only the maintainer publishes to npm. Each package in `packages/` is released
on its own, from a tag naming it: `core-vX.Y.Z` publishes `@aeronautic/core`,
and `afterburner-v*`, `wing-vapor-v*`, `contrails-v*`, `lights-v*`,
`countermeasures-v*`, `gunfire-v*`, `controls-v*`, `flight-model-v*`, `hud-v*`, `tires-v*`, `rotor-v*`, `engine-sound-v*`, `damage-v*` and
`signatures-v*` the same.

Pushing a tag runs `.github/workflows/release.yml`. It checks the tag against
the package's `version`, and publishes with provenance through npm's trusted
publishing: no npm token is stored anywhere. A first job runs every check and
builds, with no access to npm. A second one, which installs nothing, waits for
the maintainer's approval in the `npm` environment and publishes that build with
`scripts/release/publish.mjs`. Before approving, you can download the build from the
run's page. Once the package is on npm, it
creates the GitHub release for the tag, with what the package's `CHANGELOG.md`
says of that version. A version such as 1.0.0-beta.0 goes under npm's `beta` tag
and is marked as a prerelease. A run stops at once if the changelog doesn't have it. Afterburner's stable releases are marked Latest.

- [A new version](#a-new-version)
- [The 1.0 beta](#the-10-beta)
- [When a release run fails](#when-a-release-run-fails)
- [A new package](#a-new-package)
- [The Rust crates](#the-rust-crates)
- [One-time setup](#one-time-setup)

## A new version

1. Run `pnpm version-packages` on a branch, read what it wrote, and merge it
   through a pull request (`main` takes no direct pushes). From the
   [changesets](.changeset/README.md) merged since the last time, it bumps each
   package's `version` and its skills' `library_version`, and writes its
   `CHANGELOG.md`.
2. Update your `main` and tag the merged commit `<package>-vX.Y.Z`:

   ```bash
   git checkout main
   git pull
   git tag afterburner-v0.5.0
   git push origin afterburner-v0.5.0
   ```

3. Approve the run in the Actions tab.

Each tag has a run of its own, so several can wait for approval at once. Push the
tags one by one: GitHub starts no run when more than three are pushed together.
Approve a package only once those it takes as peers are on npm.

**Core first.** The others take `@aeronautic/core` as a peer, written
`workspace:^` in the repo. Packing replaces it with a caret on the core version
at the time, so afterburner packed against core 1.0.0 asks for `^1.0.0`, which
takes every 1.x. `^1.0.0-beta.0` takes the later betas of 1.0.0, 1.0.0 and every
1.x, and no beta of 1.1. When a package needs a new core:

1. Release core.
2. Then release each package that needs it, so it is packed against that core.

A major core release leaves every package still asking for the old one out of
range. `pnpm version-packages` gives each of them a major for it, even with no
other change. Release them all after core, or they can't be installed beside the
new one.

## The 1.0 beta

Changesets is in prerelease mode (`.changeset/pre.json`), so
`pnpm version-packages` writes 1.0.0-beta.1, then 1.0.0-beta.2, whatever the
bump asked for. A version with a suffix publishes under the npm tag it names,
`beta`, so a plain `pnpm add` still installs the last stable one, and its GitHub
release is marked as a prerelease.

To release 1.0.0, in one pull request:

1. Run `pnpm changeset pre exit`, then `pnpm version-packages`.
2. Take `@beta` out of the install commands and `/beta` out of the npm badges
   (`git grep -E '@beta|/beta\)'`), and the note on the beta out of `README.md`,
   core's installation page and the upgrade guide.

## When a release run fails

Nothing is published unless the run gets to its Publish step, so a failed run
can be run again.

- **Something outside the repo** (an npm setting, a missing trusted publisher,
  a flaky runner): fix it and re-run the failed run from the Actions tab.
- **Something in the repo** (a check fails, the workflow is wrong): a run uses
  the workflow and the code as they are at the tagged commit, so a re-run
  fails the same way. Fix it through a pull request, then move the tag onto the
  new `main`:

  ```bash
  git checkout main
  git pull
  git tag -d afterburner-v0.5.0
  git push origin :refs/tags/afterburner-v0.5.0
  git tag afterburner-v0.5.0
  git push origin afterburner-v0.5.0
  ```

  Move a tag only while its version isn't on npm. Once it is, the version is
  spent: bump to the next one instead.

## A new package

Say it's `packages/<name>`, published as `@aeronautic/<name>`.

### In the repo

1. **The package.** Copy `packages/controls`: `package.json`, `tsconfig.json`,
   `tsdown.config.ts`, `vitest.config.ts`, `LICENSE`, a `README.md` and a
   `CHANGELOG.md` with its first version. In
   `package.json`, set `name`, `version` (start at `1.0.0-beta.0`
   during the beta, and add it to `initialVersions` in `.changeset/pre.json`), `description`,
   `keywords`, `homepage`, `repository.directory` and `exports`. Keep
   `files`, `publishConfig.access: "public"` and a `@aeronautic/core`
   dependency as `workspace:^`, in `devDependencies` and in
   `peerDependencies`.
2. **The build.** Add `--filter @aeronautic/<name>` to `build` in the root
   `package.json`, after core.
3. **The release workflow.** In `.github/workflows/release.yml`, add
   `"<name>-v*"` to `on.push.tags`.
4. **The skill.** Write `packages/<name>/skills/<task-name>/SKILL.md`, and list
   it in the README's table: see "Keeping the skills current" in
   [AGENTS.md](AGENTS.md).
5. **The docs.** In `apps/docs`:
   - add `"@aeronautic/<name>": "workspace:*"` to `package.json`;
   - point each entry of the package at its source in `next.config.ts`
     (`resolveAlias`) and `tsconfig.json` (`paths`), so the docs run it
     without a build;
   - add `content/docs/<name>` with its `meta.json`, and the folder to
     `content/docs/meta.json`.
6. **The words.** Add it to the packages table and the release tags in
   `README.md`, to the layout table in `CONTRIBUTING.md`, to the release tags
   at the top of this file, and to the versions asked for in
   `.github/ISSUE_TEMPLATE/bug.yml`.

Then run what CI runs (see [AGENTS.md](AGENTS.md), Checks) and merge it through a pull
request.

### On GitHub

7. **The `npm` environment** (Settings → Environments → `npm` → Deployment
   branches and tags): add the `<name>-v*` tag pattern. A tag it doesn't list
   can't run in the environment, and the run fails at once.
8. **The tag ruleset** (Settings → Rules → Rulesets): add `<name>-v*` to the
   targets, so only the maintainer can create, move or delete those tags.

### The first version, by hand

Trusted publishing is set on a package that exists, so its first version goes
up from your machine, with your 2FA code.

9. **Publish it**, from the merged `main`. Pack it with pnpm, which writes the
   `workspace:^` on core as the version core is at; `npm publish` on the folder
   would publish `workspace:^` as is, and nobody could install it.

   ```bash
   git checkout main
   git pull
   pnpm install
   pnpm build
   cd packages/<name>
   npm pkg delete scripts devDependencies
   pnpm pack
   npm publish aeronautic-<name>-1.0.0-beta.0.tgz --access public --tag beta
   git restore package.json
   rm aeronautic-<name>-1.0.0-beta.0.tgz
   ```

   Check it on npmjs.com: its `@aeronautic/core` should read `^1.0.0-beta.0`
   (or whatever core is at), never `workspace:^`.

10. **Set it up on npmjs.com**, in the package's settings:
    - add a trusted publisher: GitHub Actions, `Romainlg29/aeronautic`,
      workflow `release.yml`, environment `npm`;
    - set publishing access to **Require two-factor authentication and
      disallow tokens**. Trusted publishing still works with this on, and
      nothing else can publish.

11. **Tag it and make its GitHub release.** Pushing the tag starts a release
    run: reject it at the approval step, the version is already on npm.

    ```bash
    git tag <name>-v1.0.0-beta.0
    git push origin <name>-v1.0.0-beta.0
    gh release create <name>-v1.0.0-beta.0 --verify-tag --prerelease --notes "$(node scripts/release/notes.mjs <name>-v1.0.0-beta.0)"
    ```

From the next version on, it releases like the others: see
[A new version](#a-new-version).

## The Rust crates

Five of the crates in `crates/` can go on crates.io: `aeronautic-flight-data`,
`aeronautic-radar-cross-section`, `aeronautic-infrared-signature`,
`aeronautic-shape`, and `aeronautic-signature`, which the radar and infrared
ones depend on. The capture tools have `publish = false` and stay in the repo.
The crates share one version, the workspace's, and no workflow publishes them.

A published version is there for good: it can be yanked, not replaced.

1. For the first release, log in to [crates.io](https://crates.io) with GitHub,
   verify your email in its settings, create an API token that can publish new
   crates and updates, and give it to `cargo login`.
2. For a later release, bump `version` in the root `Cargo.toml`, and beside
   `aeronautic-signature` in the same file. Run `cargo check`, which updates
   `Cargo.lock`, and merge it through a pull request. Before 1.0, a change that
   breaks an app bumps the second number.
3. From the merged `main`, look at what would go up, then publish. Cargo skips
   the crates that stay, and uploads `aeronautic-signature` before the two that
   need it:

   ```bash
   git checkout main
   git pull
   cargo publish --workspace --dry-run
   cargo publish --workspace
   ```

4. After the first release, replace the `git = "…"` dependencies in
   `crates/README.md` and in the skills of `packages/signatures` with versions
   (`git grep 'git = "https'`), and revoke the token if you won't use it again.

If it stops partway, publish the rest by name with `cargo publish -p <crate>`:
the versions already up are refused.

## One-time setup

Already done for this repo; kept for a fork or a rebuild.

- **GitHub account:** two-factor authentication on.
- **Environment:** Settings → Environments → New environment `npm`, with
  **Required reviewers** set to yourself and **Deployment branches and tags**
  limited to the `core-v*`, `afterburner-v*`, `wing-vapor-v*`,
  `contrails-v*`, `lights-v*`, `countermeasures-v*`, `gunfire-v*`,
  `controls-v*`, `flight-model-v*`, `hud-v*`, `tires-v*`, `rotor-v*`,
  `engine-sound-v*`, `damage-v*` and `signatures-v*` tag patterns.
- **Tag ruleset:** Settings → Rules → Rulesets → New tag ruleset targeting
  `v*`, `core-v*`, `afterburner-v*`, `wing-vapor-v*`, `contrails-v*`, `lights-v*`,
  `countermeasures-v*`, `gunfire-v*`, `controls-v*`, `flight-model-v*`,
  `hud-v*`, `tires-v*`, `rotor-v*`, `engine-sound-v*`, `damage-v*` and
  `signatures-v*`,
  restricting creations, updates and deletions, with no bypass list except
  Repository admin.
- **Branch ruleset** on `main`: require a pull request and the CI check.
- **Pages:** Settings → Pages → Source: GitHub Actions, for the docs.
- **Security:** Settings → Code security, turn on private vulnerability
  reporting and Dependabot alerts.

Afterburner was tagged `vX.Y.Z` up to 0.3.0, before the repo held more than
one package. Those tags no longer start a release.
