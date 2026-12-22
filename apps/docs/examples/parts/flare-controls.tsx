import type { FC } from "react";
import type { Vector3Tuple } from "three";
import { Choice, Controls, Range, VisibilityRange } from "../shared/controls";
import { AIRSPEEDS } from "./chaff-controls";

/**
 * Close under the tail, or far enough off to see a program's flares fall away:
 * at 250 m/s each burns out half a kilometre back and forty metres down.
 */
export const VIEWS: Record<
  "close" | "side",
  { label: string; camera: Vector3Tuple; target: Vector3Tuple }
> = {
  close: {
    label: "close, under the tail",
    camera: [-42, 4, -14],
    target: [0, -6, 28],
  },
  side: {
    label: "off the side, 650 m",
    camera: [-650, -20, 260],
    target: [0, -20, 260],
  },
};

export type FlareSettings = {
  view: keyof typeof VIEWS;
  airspeed: keyof typeof AIRSPEEDS;
  salvo: number;
  burst: number;
  visibilityMeters: number;
  ev100: number;
  altitudeMeters: number;
};

/** Two flares a burst, four bursts, a clear night, a kilometre up. */
export const START_SETTINGS: FlareSettings = {
  altitudeMeters: 1000,
  view: "close",
  airspeed: "fast",
  salvo: 4,
  burst: 2,
  visibilityMeters: 23_000,
  ev100: 8,
};

type FlareControlsProps = {
  settings: FlareSettings;
  change: (next: Partial<FlareSettings>) => void;
  fire: (payload: "flare" | "chaff") => void;

  /** Whether the altitude is shown */
  altitude: boolean;
};

/** How many a burst and how many bursts, and what the night is like. */
const Program: FC<Pick<FlareControlsProps, "settings" | "change">> = ({
  settings,
  change,
}) => (
  <>
    <Range
      label={`burst ${settings.burst}`}
      min={1}
      max={4}
      step={1}
      value={settings.burst}
      onChange={(burst) => change({ burst })}
    />
    <Range
      label={`salvo ${settings.salvo}`}
      min={1}
      max={8}
      step={1}
      value={settings.salvo}
      onChange={(salvo) => change({ salvo })}
    />
    <Range
      label={`exposure EV ${settings.ev100.toFixed(1)}`}
      min={2}
      max={14}
      step={0.1}
      value={settings.ev100}
      onChange={(ev100) => change({ ev100 })}
    />
  </>
);

/** The flare and chaff buttons, the view, the airspeed and the program. */
export const FlareControls: FC<FlareControlsProps> = ({
  settings,
  change,
  fire,
  altitude,
}) => (
  <Controls>
    <button type="button" onClick={() => fire("flare")}>
      Flares
    </button>
    <button type="button" onClick={() => fire("chaff")}>
      Chaff
    </button>
    <Choice
      label="view"
      table={VIEWS}
      value={settings.view}
      onChange={(view) => change({ view })}
    />
    <Choice
      label="airspeed"
      table={AIRSPEEDS}
      value={settings.airspeed}
      onChange={(airspeed) => change({ airspeed })}
    />
    {altitude && (
      <Range
        label={`altitude ${(settings.altitudeMeters / 1000).toFixed(1)} km`}
        min={0}
        max={15_000}
        step={500}
        value={settings.altitudeMeters}
        onChange={(altitudeMeters) => change({ altitudeMeters })}
      />
    )}
    <VisibilityRange
      meters={settings.visibilityMeters}
      onChange={(visibilityMeters) => change({ visibilityMeters })}
    />
    <Program settings={settings} change={change} />
  </Controls>
);
