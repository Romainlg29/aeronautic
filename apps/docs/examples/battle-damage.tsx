import { readCapture } from "@aeronautic/core";
import {
  Damage,
  DamagePoint,
  type ExplosionsHandle,
  Explosions,
} from "@aeronautic/damage/react";
import { useLoader } from "@react-three/fiber";
import { type FC, type RefObject, useMemo, useRef } from "react";
import { FileLoader } from "three";
import { basePath } from "@/lib/shared";
import { Controls, Range, useSettings } from "./shared/controls";
import { useFlyingFighter } from "./shared/fighter";
import { Stage } from "./shared/stage";

const LEFT_ENGINE = [-0.6, 0.35, 6.2] as const;
const RIGHT_WING = [3.4, 0.05, 1] as const;

const readsBytes = (loader: FileLoader<unknown>) => {
  loader.setResponseType("arraybuffer");
};

/** The fighter's shape, as the repository's `shape-capture` wrote it. */
const useFighterShape = () => {
  const file = useLoader(FileLoader, `${basePath}/fighter.shape`, readsBytes);

  return useMemo(() => readCapture(file as ArrayBuffer), [file]);
};

const START_SETTINGS = {
  engineSmoke: 1,
  engineFire: 1,
  wingSmoke: 0.5,
  airspeedMetersPerSecond: 180,
};

type FighterProps = {
  settings: typeof START_SETTINGS;
  explosions: RefObject<ExplosionsHandle | null>;
};

/** The fighter, its left engine burning and its right wing holed. */
const HitFighter: FC<FighterProps> = ({ settings, explosions }) => {
  const { scene } = useFlyingFighter();
  const capture = useFighterShape();
  const { airspeedMetersPerSecond } = settings;

  return (
    <>
      <primitive object={scene} />
      <Damage
        capture={capture}
        airspeedMetersPerSecond={airspeedMetersPerSecond}
      >
        <DamagePoint
          onSkin={false}
          position={LEFT_ENGINE}
          smoke={settings.engineSmoke}
          fire={settings.engineFire}
        />
        <DamagePoint
          position={RIGHT_WING}
          smoke={settings.wingSmoke}
          radiusMeters={0.25}
        />
      </Damage>
      {/* The fighter stays put and the air goes by, taking the smoke along */}
      <Explosions
        ref={explosions}
        radiusMeters={3}
        fireSeconds={0.8}
        windMetersPerSecond={[0, 0, airspeedMetersPerSecond]}
      />
    </>
  );
};

/** The docs' fighter limping home. */
const BattleDamageExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const explosions = useRef<ExplosionsHandle>(null);

  /** The engine is hit: a burst there, and it burns. */
  const hitEngine = () => {
    explosions.current?.explode({ position: LEFT_ENGINE });
    change({ engineSmoke: 1, engineFire: 1 });
  };

  return (
    <Stage
      camera={[-24, 9, -8]}
      target={[0, 0, 9]}
      fov={45}
      floor={null}
      reflections
      daylight
      overlay={
        <Controls>
          <button type="button" onClick={hitEngine}>
            Hit the engine
          </button>
          <Range
            label="engine smoke"
            min={0}
            max={1}
            value={settings.engineSmoke}
            onChange={(engineSmoke) => change({ engineSmoke })}
          />
          <Range
            label="engine fire"
            min={0}
            max={1}
            value={settings.engineFire}
            onChange={(engineFire) => change({ engineFire })}
          />
          <Range
            label="wing smoke"
            min={0}
            max={1}
            value={settings.wingSmoke}
            onChange={(wingSmoke) => change({ wingSmoke })}
          />
          <Range
            label="airspeed"
            unit=" m/s"
            min={0}
            max={300}
            step={5}
            value={settings.airspeedMetersPerSecond}
            onChange={(airspeedMetersPerSecond) =>
              change({ airspeedMetersPerSecond })
            }
          />
        </Controls>
      }
    >
      <HitFighter settings={settings} explosions={explosions} />
    </Stage>
  );
};

export default BattleDamageExample;
