# Changesets

A pull request that changes what a published package does adds a changeset: run
`pnpm changeset`, pick the packages and the bump, and write the changelog's
line for the people who use them. Docs, playground and tests need none.

CI refuses a change under a package's `src` without one. When it changes
nothing for users, a refactor for instance, add an empty one with
`pnpm changeset --empty`.

A major is for what breaks, a minor for new features, a patch for fixes. While
1.0 is in beta, each of them gives the next beta.

`pnpm version-packages` turns the pending changesets into versions and each
package's `CHANGELOG.md`, which ships on npm and is the GitHub release's notes:
see [RELEASING.md](../RELEASING.md).
