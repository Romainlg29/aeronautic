import type { FC } from "react";
import type { Vector3Tuple } from "three";
import { Choice, Controls, Range } from "../shared/controls";

type View = {
  label: string;
  camera: Vector3Tuple;
  target: Vector3Tuple;

  /** Whether the camera goes along with the aircraft */
  isRiding: boolean;
};

/** The aircraft touches down at the origin, going towards -Z. */
export const VIEWS = {
  runway: {
    label: "Beside the runway",
    camera: [-11, 1.8, 5],
    target: [0, 0.8, -7],
    isRiding: false,
  },
  along: {
    label: "Along with it",
    camera: [-13, 3.5, 21],
    target: [0, 1, 5],
    isRiding: true,
  },
} satisfies Record<string, View>;

export type LandingChoices = {
  view: keyof typeof VIEWS;
  knots: number;
  waterMillimeters: number;
};

/** A fighter's landing speed, on a dry runway. */
export const START_SETTINGS: LandingChoices = {
  view: "runway",
  knots: 140,
  waterMillimeters: 0,
};

/** Where to look from, how fast it lands, and how wet the runway is. */
export const LandingControls: FC<{
  settings: LandingChoices;
  change: (next: Partial<LandingChoices>) => void;
}> = ({ settings, change }) => (
  <Controls>
    <Choice
      label="view"
      table={VIEWS}
      value={settings.view}
      onChange={(view) => change({ view })}
    />
    <Range
      label="touchdown"
      unit=" kt"
      min={80}
      max={180}
      step={5}
      value={settings.knots}
      onChange={(knots) => change({ knots })}
    />
    <Range
      label="water"
      reading={
        settings.waterMillimeters === 0
          ? "dry"
          : `${settings.waterMillimeters.toFixed(1)} mm`
      }
      min={0}
      max={6}
      step={0.1}
      value={settings.waterMillimeters}
      onChange={(waterMillimeters) => change({ waterMillimeters })}
    />
  </Controls>
);
