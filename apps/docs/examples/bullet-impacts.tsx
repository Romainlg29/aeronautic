import type { ImpactSurface } from "@aeronautic/gunfire";
import {
  BulletImpacts,
  type BulletImpactsHandle,
  Gunfire,
  type GunfireHandle,
  GunfireMuzzle,
} from "@aeronautic/gunfire/react";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { type FC, type RefObject, useCallback, useRef } from "react";
import { type Group, Vector3 } from "three";
import { findHit, hitOf } from "./parts/find-hit";
import { FiringRange, TARGETS } from "./parts/firing-range";
import { Choice, Controls, Range, useSettings } from "./shared/controls";
import { Stage } from "./shared/stage";

const CAMERA = [-2, 4.5, 20] as const;
const TARGET = [2, 1.5, -4] as const;

/** Where the gun is: over the camera's shoulder. */
const MUZZLE = [10, 14, 70] as const;

const START_SETTINGS = {
  target: "metal" as ImpactSurface,
  tracerEvery: 5,
  dustHeightMeters: 3,
  splashHeightMeters: 4,
  timeScale: 1,
};

type Settings = typeof START_SETTINGS;

const toward = ({ target }: Settings) => {
  const [x, y, z] = TARGETS[target].at;

  return [x - MUZZLE[0], y - MUZZLE[1], z - MUZZLE[2]] as const;
};

/** A gun, what it shoots at, and what its rounds knock out of it. */
const Shooting: FC<{
  settings: Settings;
  gunfire: RefObject<GunfireHandle | null>;
}> = ({ settings, gunfire }) => {
  const range = useRef<Group>(null);
  const impacts = useRef<BulletImpactsHandle>(null);
  const camera = useThree((state) => state.camera);

  const stopRound = useCallback((from: Vector3, to: Vector3) => {
    const hit = range.current && findHit(range.current, from, to);

    if (hit) impacts.current?.hit(hit);

    return Boolean(hit);
  }, []);

  /** A click is a round from the camera. */
  const shoot = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    impacts.current?.hit(hitOf(event, camera.getWorldDirection(new Vector3())));
  };

  return (
    <>
      <FiringRange ref={range} onHit={shoot} />
      <Gunfire
        ref={gunfire}
        airspeedMetersPerSecond={0}
        roundsPerMinute={1800}
        tracerEvery={settings.tracerEvery}
        dispersionRadians={0.01}
        smokeSquareMetersPerSecond={0}
        timeScale={settings.timeScale}
        stopRound={stopRound}
      >
        <GunfireMuzzle position={MUZZLE} direction={toward(settings)} />
      </Gunfire>
      <BulletImpacts
        ref={impacts}
        dustHeightMeters={settings.dustHeightMeters}
        splashHeightMeters={settings.splashHeightMeters}
        timeScale={settings.timeScale}
      />
    </>
  );
};

/** What it is aimed at, what glows, how high things fly, and the clock. */
const Dials: FC<{
  settings: Settings;
  change: (next: Partial<Settings>) => void;
}> = ({ settings, change }) => (
  <>
    <Choice
      label="at"
      table={TARGETS}
      value={settings.target}
      onChange={(target) => change({ target })}
    />
    <Range
      label="tracer every"
      min={0}
      max={5}
      step={1}
      value={settings.tracerEvery}
      onChange={(tracerEvery) => change({ tracerEvery })}
    />
    <Range
      label="dust height"
      unit=" m"
      min={1}
      max={8}
      step={0.5}
      value={settings.dustHeightMeters}
      onChange={(dustHeightMeters) => change({ dustHeightMeters })}
    />
    <Range
      label="splash height"
      unit=" m"
      min={1}
      max={10}
      step={0.5}
      value={settings.splashHeightMeters}
      onChange={(splashHeightMeters) => change({ splashHeightMeters })}
    />
    <Range
      label="time"
      unit="×"
      min={0.05}
      max={1}
      step={0.05}
      value={settings.timeScale}
      onChange={(timeScale) => change({ timeScale })}
    />
  </>
);

/** A shore to shoot at: sparks, dust and splashes. */
const BulletImpactsExample: FC = () => {
  const [settings, change] = useSettings<Settings>(START_SETTINGS);
  const gunfire = useRef<GunfireHandle>(null);

  return (
    <Stage
      camera={[...CAMERA]}
      target={[...TARGET]}
      fov={45}
      floor={null}
      daylight
      overlay={
        <Controls>
          <button type="button" onClick={() => gunfire.current?.burst(40)}>
            Fire a burst
          </button>
          <Dials settings={settings} change={change} />
        </Controls>
      }
    >
      <Shooting settings={settings} gunfire={gunfire} />
    </Stage>
  );
};

export default BulletImpactsExample;
