import { useSyncExternalStore } from "react";

/**
 * The keys held down, by the physical key, as the name each went down as. A
 * key is let go on its own release alone, and Shift changes its name between
 * the two, so the physical key is what matches them.
 */
const held = new Map<string, string>();
const listeners = new Set<() => void>();
const NONE: ReadonlySet<string> = new Set();
let names = NONE;

const publish = () => {
  names = new Set(held.values());
  for (const listener of listeners) listener();
};

const press = (event: KeyboardEvent) => {
  const id = event.code || event.key;

  if (held.has(id)) return;

  held.set(id, event.key.toLowerCase());
  publish();
};

const release = (event: KeyboardEvent) => {
  if (held.delete(event.code || event.key)) publish();
};

/** Away from the page no release comes: everything is let go. */
const releaseAll = () => {
  if (held.size === 0) return;

  held.clear();
  publish();
};

const onHidden = () => {
  if (document.hidden) releaseAll();
};

const listen = () => {
  window.addEventListener("keydown", press, true);
  window.addEventListener("keyup", release, true);
  window.addEventListener("blur", releaseAll);
  document.addEventListener("visibilitychange", onHidden);
};

const stopListening = () => {
  window.removeEventListener("keydown", press, true);
  window.removeEventListener("keyup", release, true);
  window.removeEventListener("blur", releaseAll);
  document.removeEventListener("visibilitychange", onHidden);
  held.clear();
  names = NONE;
};

/**
 * Follows the keys held down.
 * @param listener Called whenever one goes down or up
 * @returns How to stop
 */
export const subscribeKeys = (listener: () => void) => {
  if (listeners.size === 0) listen();

  listeners.add(listener);

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) stopListening();
  };
};

/** Whether a key is held down, by its lower-case name. */
export const isHeld = (name: string) => names.has(name);

/** The same, rendered whenever it changes. */
export const useKeyHold = (name: string) =>
  useSyncExternalStore(
    subscribeKeys,
    () => isHeld(name.toLowerCase()),
    () => false,
  );
