import { useFrameOrder } from "@aeronautic/core/react";
import type { BladeState } from "@aeronautic/flight-model";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import type { RotorHandle } from "@aeronautic/rotor/react";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useRef } from "react";

/** A smaller change than this is not seen: the drawing is left as it is. */
const SEEN_RADIANS_PER_SECOND = 0.2;
const SEEN_PITCH_RADIANS = 0.004;
const SEEN_THRUST_SHARE = 0.02;

/** What a propeller or a rotor does, as the flight model writes it. */
export type FlownBlades = Required<BladeState>;

const createBlades = (): FlownBlades => ({
  rotorSpeedRadiansPerSecond: 0,
  bladePitchRadians: 0,
  thrustNewtons: 0,
  shaftPowerWatts: 0,
});

const isSeen = (blades: FlownBlades, drawn: FlownBlades) => {
  const { rotorSpeedRadiansPerSecond, bladePitchRadians, thrustNewtons } =
    blades;

  return (
    Math.abs(rotorSpeedRadiansPerSecond - drawn.rotorSpeedRadiansPerSecond) >
      SEEN_RADIANS_PER_SECOND ||
    Math.abs(bladePitchRadians - drawn.bladePitchRadians) >
      SEEN_PITCH_RADIANS ||
    Math.abs(thrustNewtons - drawn.thrustNewtons) >
      SEEN_THRUST_SHARE * Math.abs(drawn.thrustNewtons)
  );
};

/** Works the drawing out again, a few times a second at most. */
const draw = (rotor: RotorHandle, blades: FlownBlades) =>
  rotor.setSettings({
    ...rotor.settings,
    rotorSpeedRadiansPerSecond: blades.rotorSpeedRadiansPerSecond,
    bladePitchRadians: blades.bladePitchRadians,
    thrustNewtons: Math.max(blades.thrustNewtons, 0),
  });

/**
 * Turns a `<Rotor>` as the flight model turns it.
 * @param model What flies
 * @param index Which propeller: a helicopter's main rotor is 0, its tail's 1
 * @param rotor What draws it
 * @returns What the blades do, the same object every frame, for their sound
 */
export const useFlownBlades = (
  model: RefObject<FlightModelHandle | null>,
  index: number,
  rotor: RefObject<RotorHandle | null>,
): FlownBlades => {
  const { current: blades } = useRef(createBlades());
  const { current: drawn } = useRef(createBlades());
  const order = useFrameOrder(-1);

  useFrame(() => {
    if (!model.current) return;

    model.current.writeBlades(blades, index);

    if (!rotor.current || !isSeen(blades, drawn)) return;

    Object.assign(drawn, blades);
    draw(rotor.current, blades);
  }, order);

  return blades;
};
