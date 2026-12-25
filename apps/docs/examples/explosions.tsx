import { type ExplosionsHandle, Explosions } from "@aeronautic/damage/react";
import { type FC, useEffect, useRef } from "react";
import { Controls, Range, useSettings } from "./shared/controls";
import { Stage } from "./shared/stage";

const CAMERA = [-46, 16, 62] as const;
const TARGET = [0, 8, 0] as const;
const EVERY_MILLISECONDS = 5000;

const START_SETTINGS = {
  radiusMeters: 12,
  fireSeconds: 1.7,
  smokeSeconds: 9,
  fireBrightness: 6,
  timeScale: 1,
};

type Settings = typeof START_SETTINGS;

/** How big, how long and how bright, and how fast time runs. */
const Dials: FC<{
  settings: Settings;
  change: (next: Partial<Settings>) => void;
}> = ({ settings, change }) => (
  <>
    <Range
      label="radius"
      unit=" m"
      min={4}
      max={25}
      step={1}
      value={settings.radiusMeters}
      onChange={(radiusMeters) => change({ radiusMeters })}
    />
    <Range
      label="fire lasts"
      unit=" s"
      min={0.3}
      max={5}
      step={0.1}
      value={settings.fireSeconds}
      onChange={(fireSeconds) => change({ fireSeconds })}
    />
    <Range
      label="smoke lasts"
      unit=" s"
      min={2}
      max={20}
      step={1}
      value={settings.smokeSeconds}
      onChange={(smokeSeconds) => change({ smokeSeconds })}
    />
    <Range
      label="fire brightness"
      min={1}
      max={15}
      step={0.5}
      value={settings.fireBrightness}
      onChange={(fireBrightness) => change({ fireBrightness })}
    />
    <Range
      label="time"
      unit="×"
      min={0.1}
      max={1}
      step={0.05}
      value={settings.timeScale}
      onChange={(timeScale) => change({ timeScale })}
    />
  </>
);

/** Somewhere near the middle, above the ground. */
const nearby = () =>
  [(Math.random() - 0.5) * 30, 7, (Math.random() - 0.5) * 20] as const;

/** An explosion every few seconds, and one more at each press. */
const ExplosionsExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const explosions = useRef<ExplosionsHandle>(null);
  const explode = () => explosions.current?.explode({ position: nearby() });

  useEffect(() => {
    const first = setTimeout(explode, 600);
    const timer = setInterval(explode, EVERY_MILLISECONDS);

    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  return (
    <Stage
      camera={[...CAMERA]}
      target={[...TARGET]}
      fov={45}
      floor={0}
      daylight
      overlay={
        <Controls>
          <button type="button" onClick={explode}>
            Explode
          </button>
          <Dials settings={settings} change={change} />
        </Controls>
      }
    >
      <Explosions ref={explosions} {...settings} />
    </Stage>
  );
};

export default ExplosionsExample;
