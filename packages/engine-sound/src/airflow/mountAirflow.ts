import { takeSettings } from "@aeronautic/core";
import type { FlownNumber } from "../sources/FlownValue";
import { MountedAirflow } from "../sources/MountedAirflow";
import {
  defaultAirflowWork,
  type EngineSoundAirflowOptions,
  type EngineSoundAirflowWork,
  type MountedWind,
  resolveAirflow,
} from "./airflowOptions";

/** Say how much of something is out, if the airframe has it. */
const write = (airflow: MountedAirflow, name: string, amount: FlownNumber) => {
  const flown = airflow.amountOf(name);

  if (flown) flown.now = amount;
};

const writeOpen = (
  airflow: MountedAirflow,
  open: EngineSoundAirflowWork["open"],
) => {
  for (const name of airflow.openings) write(airflow, name, open[name] ?? 0);
};

/**
 * The wind on an airframe, and how much of that is out, to be changed.
 * @internal
 */
export const createAirflow = (
  options: EngineSoundAirflowOptions,
  place: number,
) => {
  const airflow = new MountedAirflow(resolveAirflow(options), place);
  const { gear, flaps, open } = options;
  const work = takeSettings(defaultAirflowWork(), { gear, flaps, open });

  write(airflow, "gear", work.gear);
  write(airflow, "flaps", work.flaps);
  writeOpen(airflow, work.open);

  return { airflow, work };
};

/** @internal */
export const controlAirflow = (
  { airflow, work }: ReturnType<typeof createAirflow>,
  remove: () => void,
): MountedWind => ({
  get gear() {
    return work.gear;
  },
  set gear(amount) {
    work.gear = amount;
    write(airflow, "gear", amount);
  },
  get flaps() {
    return work.flaps;
  },
  set flaps(amount) {
    work.flaps = amount;
    write(airflow, "flaps", amount);
  },
  get open() {
    return work.open;
  },
  set open(amounts) {
    work.open = amounts;
    writeOpen(airflow, amounts);
  },
  remove,
});
