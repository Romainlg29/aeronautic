import { type Carried, sumLoads } from "../capture/additions";
import type { Loading } from "../Fleet";
import type { Aircraft } from "../types";
import { joinContacts } from "./contacts";

/**
 * What carrying something changes about an aircraft.
 * @param aircraft The aircraft
 * @param carried How much of each thing there is, by name
 * @param index Which aircraft it is
 * @returns Its loads added up, and all of it that the ground can touch
 * @internal
 */
export const loadingOf = (
  aircraft: Aircraft,
  carried: Carried,
  index: number,
): Loading => {
  const { captured, contacts, addedContacts } = aircraft;
  const additions = captured?.data.additions ?? [];
  const known = new Set([
    ...additions.map(({ name }) => name),
    ...addedContacts.keys(),
  ]);

  for (const name of Object.keys(carried)) {
    if (!known.has(name)) {
      const names = [...known].map((each) => JSON.stringify(each));

      throw new Error(
        `@aeronautic/flight-model: nothing was captured as "${name}". Name one of [${names.join(", ")}], or capture the model again with it in \`flight-capture --states\`.`,
      );
    }
  }

  const loads = additions
    .filter(({ name }) => name in carried)
    .map((addition) => [addition, carried[addition.name]] as const);
  // A bay half open sticks out about as far as an open one
  const added = [...addedContacts]
    .filter(([name]) => carried[name] > 0)
    .map(([, each]) => each);

  return {
    index,
    loads: loads.length > 0 ? sumLoads(loads, captured?.fromCaptured) : null,
    contacts:
      contacts && added.length > 0
        ? joinContacts([contacts, ...added])
        : contacts,
  };
};
