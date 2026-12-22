import type { CountermeasuresHandle } from "@aeronautic/countermeasures/react";
import { type RegisterableHotkey, useHotkeys } from "@tanstack/react-hotkeys";
import { type RefObject, useEffect, useRef, useState } from "react";
import { isHeld, subscribeKeys } from "./keyboard";

// The keyboard, as War Thunder's keyboard-only controls lay it out. Nothing
// flies: what the keys change is the flight that the effects read

/** Where the keys put the controls, each -1 to 1. */
export type Keys = {
  pitch: number;
  roll: number;
  yaw: number;

  /** Which way the throttle runs */
  throttle: number;
};

/** The levers, each 0 to 1. */
export type Levers = {
  gear: number;
  flaps: number;
  airbrake: number;
};

/** Up, combat, landing. */
const FLAP_NOTCHES = [0, 0.5, 1];

const nextNotch = (flaps: number) =>
  FLAP_NOTCHES[(FLAP_NOTCHES.indexOf(flaps) + 1) % FLAP_NOTCHES.length] ?? 0;

const anyHeld = (names: string[]) => names.some((name) => isHeld(name));

/** Which way two sets of keys push an axis. */
const axis = (plus: string[], minus: string[]) =>
  Number(anyHeld(plus)) - Number(anyHeld(minus));

/** The keys held down as the axes they push, in a ref read each frame. */
const useKeys = (): RefObject<Keys> => {
  const keys = useRef<Keys>({ pitch: 0, roll: 0, yaw: 0, throttle: 0 });

  useEffect(
    () =>
      subscribeKeys(() => {
        keys.current = {
          // S pulls the stick aft, nose up, the flight's positive pitch
          pitch: axis(["s", "arrowdown"], ["w", "arrowup"]),
          roll: axis(["d", "arrowright"], ["a", "arrowleft"]),
          yaw: axis(["e"], ["q"]),
          throttle: axis(["shift"], ["control"]),
        };
      }),
    [],
  );

  return keys;
};

/** A key with Shift held as well as without, so it works in full throttle. */
const both = (key: string, callback: () => void) =>
  [key, `Shift+${key}`].map((hotkey) => ({
    hotkey: hotkey as RegisterableHotkey,
    callback,
  }));

/**
 * What a held Ctrl and a flight key would do in the browser: save the page,
 * bookmark it, search. Ctrl+W, closing the tab, can't be held back.
 */
const BROWSER_CHORDS = ["S", "D", "E", "Q", "A"].map((key) => ({
  hotkey: `Control+${key}` as RegisterableHotkey,
  callback: () => {},
}));

/**
 * The keyboard: the stick, pedals and throttle held, and the levers toggled.
 * @returns The axes, the levers, and what its flares and chaff are fired through
 */
export const usePilot = () => {
  const keys = useKeys();
  const countermeasures = useRef<CountermeasuresHandle>(null);
  const [levers, setLevers] = useState<Levers>({
    gear: 0,
    flaps: 0,
    airbrake: 0,
  });
  const move = (next: (now: Levers) => Partial<Levers>) =>
    setLevers((now) => ({ ...now, ...next(now) }));

  useHotkeys(
    [
      ...both("G", () => move(({ gear }) => ({ gear: 1 - gear }))),
      ...both("F", () => move(({ flaps }) => ({ flaps: nextNotch(flaps) }))),
      ...both("H", () => move(({ airbrake }) => ({ airbrake: 1 - airbrake }))),
      ...both("C", () => countermeasures.current?.fire()),
      ...both("V", () => countermeasures.current?.fire({ payload: "chaff" })),
      ...BROWSER_CHORDS,
    ],
    { preventDefault: true, conflictBehavior: "allow" },
  );

  return { keys, levers, countermeasures };
};

export type Pilot = ReturnType<typeof usePilot>;
