import { useInstance } from "@aeronautic/core/react";
import {
  Rotor,
  RotorBlades,
  RotorDefaults,
  type RotorHandle,
} from "@aeronautic/rotor/react";
import type { FC, Ref } from "react";
import { LatheGeometry, Vector2, type Vector3Tuple } from "three";
import { HUB_METERS, type RotorChoices } from "./rotor-settings";

/** The cabin's half-width along its length, nose first, metres. */
const CABIN = [
  [0, -4.6],
  [0.45, -4.4],
  [0.85, -3.7],
  [1.12, -2.6],
  [1.2, -1],
  [1.15, 1.2],
  [0.8, 2.8],
  [0.42, 4],
  [0.3, 7],
  [0.2, 9.6],
  [0, 9.7],
].map(([radius, along]) => new Vector2(radius, along));

const LYING: Vector3Tuple = [Math.PI / 2, 0, 0];
const WHEELS: Vector3Tuple[] = [
  [-1.35, 0.35, -1.6],
  [1.35, 0.35, -1.6],
  [0, 0.25, 8],
];

const Paint: FC<{ color?: string }> = ({ color = "#46513f" }) => (
  <meshStandardMaterial color={color} roughness={0.65} />
);

/** A utility helicopter's body, nose along -Z, standing on y = 0. */
const Body: FC = () => {
  const cabin = useInstance(() => new LatheGeometry(CABIN, 32), []);

  return (
    <>
      <mesh geometry={cabin} rotation={LYING} position={[0, 1.75, 0]}>
        <Paint />
      </mesh>
      {/* The engines, and the mast between them */}
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} rotation={LYING} position={[x, 2.95, 0.4]}>
          <capsuleGeometry args={[0.36, 2, 8, 20]} />
          <Paint />
        </mesh>
      ))}
      <mesh position={[0, HUB_METERS - 0.45, 0]}>
        <cylinderGeometry args={[0.13, 0.22, 1, 16]} />
        <Paint color="#23272b" />
      </mesh>
      <mesh position={[0, 1.95, -3.45]} rotation={[0.55, 0, 0]}>
        <sphereGeometry args={[0.86, 24, 16]} />
        <meshStandardMaterial color="#10161c" roughness={0.15} />
      </mesh>
      <mesh position={[0, 2.9, 9.4]} rotation={[0.45, 0, 0]}>
        <boxGeometry args={[0.14, 2.6, 0.9]} />
        <Paint />
      </mesh>
      <mesh position={[0, 1.9, 9]}>
        <boxGeometry args={[3.6, 0.1, 0.8]} />
        <Paint />
      </mesh>
      {WHEELS.map((position) => (
        <mesh
          key={position.join()}
          position={position}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[position[1], position[1], 0.25, 20]} />
          <Paint color="#15171a" />
        </mesh>
      ))}
    </>
  );
};

/** The helicopter, its main rotor over the ground and its tail rotor. */
export const Helicopter: FC<{
  settings: RotorChoices;
  rotor: Ref<RotorHandle>;
  tailRotor?: Ref<RotorHandle>;
}> = ({ settings, rotor, tailRotor }) => (
  <group position={[0, settings.heightMeters, 0]}>
    <Body />
    <Rotor
      ref={rotor}
      position={[0, HUB_METERS, 0]}
      radiusMeters={8.18}
      blades={4}
      chordMeters={0.53}
      massKilograms={8000}
      rotorSpeedRadiansPerSecond={27 * settings.rotorShare}
      airspeedMetersPerSecond={settings.airspeedMetersPerSecond}
      relativeHumidity={settings.humidity}
      shutterSeconds={1 / settings.shutter}
      surface={settings.surface}
      sunDirection={[-5, 10, 5]}
    >
      <RotorDefaults />
    </Rotor>
    {/* It thrusts to the side, and turns with the main one */}
    <Rotor
      ref={tailRotor}
      position={[0.35, 3.9, 9.8]}
      up={[1, 0, 0]}
      radiusMeters={1.68}
      blades={4}
      chordMeters={0.25}
      rootMeters={0.25}
      coningRadians={0}
      massKilograms={400}
      rotorSpeedRadiansPerSecond={124 * settings.rotorShare}
      shutterSeconds={1 / settings.shutter}
    >
      <RotorBlades />
    </Rotor>
  </group>
);
