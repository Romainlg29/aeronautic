import {
  Damage,
  DamagePoint,
  type ExplosionsHandle,
  Explosions,
} from "@aeronautic/damage/react";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import {
  type FC,
  type RefObject,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { Vector3 } from "three";
import { burstOn, shoot } from "./parts/shoot-fighter";
import { Controls, Note, Range } from "./shared/controls";
import { useFlyingFighter } from "./shared/fighter";
import { useFighterHitMap } from "./shared/fighter-hit-map";
import { Stage } from "./shared/stage";

const AIRSPEED_METERS_PER_SECOND = 180;

/** Around the whole fighter: a click on it is a shot, and the hit map says at what. */
const REACH = [16, 6, 20] as const;

/** As many holes as smoke at once. */
const HOLES = 4;

const HINT = "Click the fighter to shoot it.";

type Hole = { key: number; position: Vector3 };
type FighterHandle = { burst: (meters: number) => void };

/** The fighter, holed where it is clicked, and what each shot goes through. */
const Target: FC<{
  line: RefObject<HTMLSpanElement | null>;
  ref: RefObject<FighterHandle | null>;
}> = ({ line, ref }) => {
  const { scene } = useFlyingFighter();
  const jet = useFighterHitMap();
  const camera = useThree((state) => state.camera);
  const explosions = useRef<ExplosionsHandle>(null);
  const [holes, setHoles] = useState<readonly Hole[]>([]);
  const say = (text: string) => {
    if (line.current) line.current.textContent = text;
  };

  /** The fighter is at the origin, so its frame is the world's. */
  const onClick = ({ ray, delta }: ThreeEvent<MouseEvent>) => {
    // The end of a turn of the camera
    if (delta > 4) return;

    const shot = shoot(jet, ray);

    if (!shot) return say("Missed.");

    say(`Hit: ${shot.parts.join(", then ")}.`);
    setHoles((before) => [
      ...before.slice(1 - HOLES),
      { key: (before.at(-1)?.key ?? 0) + 1, position: shot.position },
    ]);
  };

  useImperativeHandle(ref, () => ({
    burst: (meters) => {
      const at = camera.position.clone().setLength(meters);
      const hits = burstOn(jet, at);

      explosions.current?.explode({ position: at.toArray() });
      say(
        `Of 1000 fragments, ${meters} m away: ${hits.join(", ") || "none hit"}.`,
      );
    },
  }));

  return (
    <>
      <primitive object={scene} />
      <mesh onClick={onClick}>
        <boxGeometry args={[...REACH]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Damage airspeedMetersPerSecond={AIRSPEED_METERS_PER_SECOND}>
        {holes.map(({ key, position }) => (
          <DamagePoint
            key={key}
            position={position}
            smoke={0.6}
            fire={0.3}
            radiusMeters={0.2}
          />
        ))}
      </Damage>
      <Explosions
        ref={explosions}
        radiusMeters={2}
        fireSeconds={0.6}
        windMetersPerSecond={[0, 0, AIRSPEED_METERS_PER_SECOND]}
      />
    </>
  );
};

/** Which part of the fighter is hit, by a round or by a burst's fragments. */
const HitMapExample: FC = () => {
  const [meters, setMeters] = useState(12);
  const line = useRef<HTMLSpanElement>(null);
  const fighter = useRef<FighterHandle>(null);

  return (
    <Stage
      camera={[-15, 9, -13]}
      target={[0, 0, 0]}
      fov={45}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <Controls>
            <button
              type="button"
              onClick={() => fighter.current?.burst(meters)}
            >
              Burst on this side
            </button>
            <Range
              label="burst distance"
              unit=" m"
              min={4}
              max={40}
              step={1}
              value={meters}
              onChange={setMeters}
            />
          </Controls>
          <Note line={line}>{HINT}</Note>
        </>
      }
    >
      <Target line={line} ref={fighter} />
    </Stage>
  );
};

export default HitMapExample;
