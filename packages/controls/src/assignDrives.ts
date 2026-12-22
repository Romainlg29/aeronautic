import type { ControlRig } from "./ControlRig";
import { clipMatches, selects, type DriveEntry } from "./driveOptions";
import type { ControlSurface } from "./surfaceTypes";

/** Where a part was, and was going */
type Kept = { value: number; target: number; manual: number | null };

const keepValues = (rig: ControlRig): ReadonlyMap<string, Kept> =>
  new Map(
    [...rig._byName].map(([name, index]) => [
      name,
      {
        value: rig._value[index],
        target: rig._target[index],
        manual: rig._manual[index],
      },
    ]),
  );

/** The most specific drive, the later of two as specific */
const bestDrive = (
  drives: readonly DriveEntry[],
  surface: ControlSurface,
): DriveEntry | null =>
  drives
    .filter((entry) => entry.parts.includes(surface))
    .reduce<DriveEntry | null>((best, entry) => {
      const gain = best ? entry.specificity - best.specificity : 1;
      const isBetter = gain > 0 || (gain === 0 && entry.order > best!.order);

      return isBetter ? entry : best;
    }, null);

/**
 * Work out again which drive moves each part, which clip each clip drive
 * scrubs and which parts those clips move. Run when a drive or a part comes
 * or goes, never in a frame.
 * @param rig Whose they are
 * @internal
 */
export const assignDrives = (rig: ControlRig) => {
  const surfaces = rig._surfaces;
  const kept = keepValues(rig);

  for (const entry of rig._drives) {
    entry.parts = surfaces.filter((part) => selects(entry.options, part));
  }

  // Each clip to the latest drive that asks for it
  for (const channel of rig._channels) {
    channel._drive =
      [...rig._clipDrives]
        .reverse()
        .find((entry) => clipMatches(channel, entry.options)) ?? null;
  }

  const before = surfaces.map(({ name }) => kept.get(name));
  const scrubbed = rig._channels.filter((channel) => channel._drive);

  rig._byName.clear();

  for (const [index, { name }] of surfaces.entries()) {
    rig._byName.set(name, index);
  }

  rig._value = surfaces.map(({ rest }, index) => before[index]?.value ?? rest);
  rig._target = surfaces.map(
    ({ rest }, index) => before[index]?.target ?? rest,
  );
  rig._manual = surfaces.map((_unused, index) => before[index]?.manual ?? null);
  rig._rate = surfaces.map(() => 0);
  rig._clipped = surfaces.map(({ name }) =>
    scrubbed.some((channel) => channel._nodes.has(name)),
  );
  rig._driver = surfaces.map((surface) => bestDrive(rig._drives, surface));
  rig.refresh();
};
