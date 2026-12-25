import { Afterburner } from "@aeronautic/afterburner/react";
import type { MissilePropellantName } from "@aeronautic/contrails";
import { MissileMotor } from "@aeronautic/contrails/react";
import { useFrame } from "@react-three/fiber";
import { type FC, useRef, useState } from "react";
import type { EulerTuple, Group, Vector3Tuple } from "three";

const BURN_SECONDS = 5.23;

/** How long it is flown before it is taken out, its smoke staying. */
const FLIGHT_SECONDS = 7;

/** Off a fighter's rail at Mach 0.8, and pushed at some 12 g by its motor. */
const LAUNCH_METERS_PER_SECOND = 260;
const MOTOR_METERS_PER_SECOND_SQUARED = 120;

/** What the air takes off a second, once the motor is out. */
const DRAG_PER_SECOND = 0.25;

/** Where it leaves its rail: from the left, away and to the right. */
const START: Vector3Tuple = [-45, -16, -40];
const HEADING: EulerTuple = [0, -0.75, 0, "YXZ"];

/** The turn it pulls onto its target, left and up. */
const TURN_RADIANS_PER_SECOND = -0.13;
const CLIMB_RADIANS_PER_SECOND = 0.05;

/**
 * A missile, from its rail until it is taken out of the scene: its body, its
 * flame, and the motor whose smoke it leaves in the `<MissileSmoke>` round it.
 */
export const LaunchedMissile: FC<{
  propellant: MissilePropellantName;
  onGone: () => void;
}> = ({ propellant, onGone }) => {
  const missile = useRef<Group>(null);
  const flown = useRef({ seconds: 0, speed: LAUNCH_METERS_PER_SECOND });
  const [isBurning, setBurning] = useState(true);

  useFrame((_state, deltaSeconds) => {
    if (!missile.current) return;

    // A tab in the background comes back with one long frame
    const step = Math.min(deltaSeconds, 0.1);
    const now = flown.current;

    now.seconds += step;
    now.speed +=
      now.seconds < BURN_SECONDS
        ? MOTOR_METERS_PER_SECOND_SQUARED * step
        : -now.speed * DRAG_PER_SECOND * step;
    missile.current.rotation.y -= TURN_RADIANS_PER_SECOND * step;
    missile.current.rotation.x += CLIMB_RADIANS_PER_SECOND * step;
    missile.current.translateZ(-now.speed * step);

    if (isBurning && now.seconds >= BURN_SECONDS) setBurning(false);
    if (now.seconds >= FLIGHT_SECONDS) onGone();
  });

  return (
    <group ref={missile} position={START} rotation={HEADING}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.064, 0.064, 2.9, 16]} />
        <meshStandardMaterial color="#c9ccd1" roughness={0.5} />
      </mesh>
      <group position={[0, 0, 1.45]}>
        <MissileMotor propellant={propellant} burnSeconds={BURN_SECONDS} />
        {isBurning && (
          <Afterburner preset="solid-booster" nozzleRadiusMeters={0.05} />
        )}
      </group>
    </group>
  );
};
