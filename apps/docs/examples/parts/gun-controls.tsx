import type { FC } from "react";
import type { Vector3Tuple } from "three";
import { Choice, Controls, Range } from "../shared/controls";

type View = { label: string; camera: Vector3Tuple; target: Vector3Tuple };

/** Behind the wing, close on the muzzle, or off the side for the smoke. */
export const VIEWS: Record<"chase" | "muzzle" | "side", View> = {
  chase: {
    label: "chasing, behind",
    camera: [9, 5, 20],
    target: [1, 0, -20],
  },
  muzzle: {
    label: "close, at the muzzle",
    camera: [7, 2, -8],
    target: [1.2, 0.3, -3],
  },
  side: {
    label: "off the side, 120 m",
    camera: [120, 20, 20],
    target: [0, 0, 20],
  },
};

export type GunSettings = {
  view: keyof typeof VIEWS;
  tracerEvery: number;
  shutterSeconds: number;
  smoke: number;
  timeScale: number;
  ev100: number;
};

export const START_SETTINGS: GunSettings = {
  view: "chase",
  tracerEvery: 5,
  shutterSeconds: 1 / 250,
  smoke: 60,
  timeScale: 1,
  ev100: 8,
};

type GunControlsProps = {
  settings: GunSettings;
  change: (next: Partial<GunSettings>) => void;

  /** The trigger, held or let go */
  hold: (held: boolean) => void;
  burst: () => void;
};

/** What the tracers and the smoke look like, and the camera's exposure. */
const Look: FC<Pick<GunControlsProps, "settings" | "change">> = ({
  settings,
  change,
}) => (
  <>
    <Range
      label="tracer every"
      min={1}
      max={10}
      step={1}
      value={settings.tracerEvery}
      onChange={(tracerEvery) => change({ tracerEvery })}
    />
    <Range
      label="shutter"
      reading={`${(settings.shutterSeconds * 1000).toFixed(1)} ms`}
      min={0.001}
      max={1 / 60}
      step={0.0001}
      value={settings.shutterSeconds}
      onChange={(shutterSeconds) => change({ shutterSeconds })}
    />
    <Range
      label="smoke"
      reading={`${settings.smoke} m²/s`}
      min={0}
      max={200}
      step={10}
      value={settings.smoke}
      onChange={(smoke) => change({ smoke })}
    />
    <Range
      label="clock"
      reading={`× ${settings.timeScale.toFixed(2)}`}
      min={0.02}
      max={1}
      step={0.02}
      value={settings.timeScale}
      onChange={(timeScale) => change({ timeScale })}
    />
    <Range
      label="exposure"
      reading={`EV ${settings.ev100.toFixed(1)}`}
      min={4}
      max={14}
      step={0.1}
      value={settings.ev100}
      onChange={(ev100) => change({ ev100 })}
    />
  </>
);

/** The trigger, the view and the look. */
export const GunControls: FC<GunControlsProps> = ({
  settings,
  change,
  hold,
  burst,
}) => (
  <Controls>
    <button
      type="button"
      onPointerDown={() => hold(true)}
      onPointerUp={() => hold(false)}
      onPointerLeave={() => hold(false)}
      onPointerCancel={() => hold(false)}
    >
      Fire (hold)
    </button>
    <button type="button" onClick={burst}>
      Burst
    </button>
    <Choice
      label="view"
      table={VIEWS}
      value={settings.view}
      onChange={(view) => change({ view })}
    />
    <Look settings={settings} change={change} />
  </Controls>
);
