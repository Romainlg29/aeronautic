// Corrects the versions changesets plans while the packages are below 1.0.

/** The next minor, `0.3.1` to `0.4.0`. */
const nextMinor = (version) => {
  const [major, minor] = version.split(".").map(Number);

  return `${major}.${minor + 1}.0`;
};

/**
 * Gives a minor to the packages changesets sends to 1.0.0 only because a package they take as a peer left their range, as a
 * minor of core does. A changeset that asks for a major still gets it.
 * @param plan The release plan
 * @returns The plan with those releases changed
 */
export const keepBelowOne = (plan) => {
  const asked = new Set(
    plan.changesets.flatMap(({ releases }) =>
      releases.filter(({ type }) => type === "major").map(({ name }) => name),
    ),
  );

  return {
    ...plan,
    releases: plan.releases.map((release) =>
      release.type === "major" &&
      release.oldVersion.startsWith("0.") &&
      !asked.has(release.name)
        ? {
            ...release,
            type: "minor",
            newVersion: nextMinor(release.oldVersion),
          }
        : release,
    ),
  };
};
