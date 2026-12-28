import type { FC, ReactNode } from "react";
import type { Vector3Tuple } from "three";
import { Choice, Controls, Range } from "../shared/controls";

const view = (label: string, camera: Vector3Tuple, target: Vector3Tuple) => ({
  label,
  camera,
  target,
});

/** Where the trail is watched from. */
export const VIEWS = {
  alongside: view("alongside, looking back", [34, 26, -32], [0, -3, 22]),
  chase: view("chasing, behind", [-5, 7, 34], [0, -1, -4]),
  above: view("above, behind the trail", [12, 40, 120], [0, -3, 10]),
};

/** How fast it flies, as the effects' settings. */
export const AIRSPEEDS = {
  fast: { label: "250 m/s", metersPerSecond: 250 },
  slow: { label: "150 m/s", metersPerSecond: 150 },
  hovering: {
    label: "0 m/s, hovering",
    metersPerSecond: 0,
  },
};

export type ChaffSettings = {
  view: keyof typeof VIEWS;
  airspeed: keyof typeof AIRSPEEDS;
  loadFactor: number;
  elevationDegrees: number;
  bearingDegrees: number;
};

/** The sun behind the trail, so the first view sees it reflected there. */
export const START_SETTINGS: ChaffSettings = {
  view: "alongside",
  airspeed: "fast",
  loadFactor: 1,
  elevationDegrees: 20,
  bearingDegrees: 160,
};

type ChaffControlsProps = {
  settings: ChaffSettings;
  change: (next: Partial<ChaffSettings>) => void;
  hold: (held: boolean) => void;

  /** How low the sun goes */
  lowestDegrees?: number;

  /** More controls, first */
  children?: ReactNode;
};

/** The chaff button, held down, the view, the airspeed, the pull and the sun. */
export const ChaffControls: FC<ChaffControlsProps> = ({
  settings,
  change,
  hold,
  lowestDegrees = 5,
  children,
}) => (
  <Controls>
    {children}
    <button
      type="button"
      onPointerDown={() => hold(true)}
      onPointerUp={() => hold(false)}
      onPointerLeave={() => hold(false)}
    >
      Chaff, hold
    </button>
    <Choice
      label="view"
      table={VIEWS}
      value={settings.view}
      onChange={(next) => change({ view: next })}
    />
    <Choice
      label="airspeed"
      table={AIRSPEEDS}
      value={settings.airspeed}
      onChange={(airspeed) => change({ airspeed })}
    />
    <Range
      label="pull"
      reading={`${settings.loadFactor.toFixed(1)} g`}
      min={-2}
      max={9}
      step={0.5}
      value={settings.loadFactor}
      onChange={(loadFactor) => change({ loadFactor })}
    />
    <Range
      label="sun height"
      reading={`${settings.elevationDegrees}°`}
      min={lowestDegrees}
      max={85}
      step={1}
      value={settings.elevationDegrees}
      onChange={(elevationDegrees) => change({ elevationDegrees })}
    />
    <Range
      label="sun bearing"
      reading={`${settings.bearingDegrees}° off the nose`}
      min={-180}
      max={180}
      step={5}
      value={settings.bearingDegrees}
      onChange={(bearingDegrees) => change({ bearingDegrees })}
    />
  </Controls>
);
