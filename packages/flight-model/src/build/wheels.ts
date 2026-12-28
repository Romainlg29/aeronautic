import { STANDARD_GRAVITY } from "@aeronautic/core";
import { Box3, type Object3D, Vector3 } from "three";
import type { WheelInput } from "../aircraftOptions";
import { MOST_WHEELS } from "../stateLayout";
import type { AircraftWheel, Vec3 } from "../types";
import { placeInModel } from "./placeInModel";

/** What a leg and its tire give between them, all the way, metres */
const TRAVEL_METERS = 0.3;

/** How much of that they have given under the aircraft standing still */
const STANDING_SHARE = 0.5;

/** How much of a bounce the oil takes out: 1 is all of it */
const DAMPING_RATIO = 0.4;

const RADIUS_METERS = 0.38;
const STEER_RADIANS = (60 * Math.PI) / 180;

/** No wheel is set up for less of an even share than this */
const LEAST_SHARE = 0.1;

const determinant = (one: Vec3, two: Vec3, three: Vec3): number =>
  one[0] * (two[1] * three[2] - two[2] * three[1]) -
  one[1] * (two[0] * three[2] - two[2] * three[0]) +
  one[2] * (two[0] * three[1] - two[1] * three[0]);

/**
 * What each wheel carries of an aircraft standing still: loads that vary
 * evenly over the ground, hold the weight and turn it neither way.
 */
const standingShares = (places: readonly Vec3[]): number[] => {
  const even = 1 / places.length;
  const sum = (of: (place: Vec3) => number) =>
    places.reduce((total, place) => total + of(place), 0);
  const across: Vec3 = [places.length, sum(([x]) => x), sum(([, , z]) => z)];
  const right: Vec3 = [
    across[1],
    sum(([x]) => x * x),
    sum(([x, , z]) => x * z),
  ];
  const aft: Vec3 = [across[2], right[2], sum(([, , z]) => z * z)];
  const all = determinant(across, right, aft);

  // All in a line: nothing says how they share it
  if (Math.abs(all) < 1e-3) return places.map(() => even);

  const base = (right[1] * aft[2] - right[2] * aft[1]) / all;
  const byRight = (right[2] * aft[0] - right[0] * aft[2]) / all;
  const byAft = (right[0] * aft[1] - right[1] * aft[0]) / all;

  return places.map(([x, , z]) =>
    Math.max(base + byRight * x + byAft * z, even * LEAST_SHARE),
  );
};

const radiusOf = ({ radiusMeters, at }: WheelInput): number => {
  if (radiusMeters !== undefined) return radiusMeters;
  if (!("isObject3D" in at)) return RADIUS_METERS;

  const size = new Box3().setFromObject(at).getSize(new Vector3());

  return size.y > 0 ? size.y / 2 : RADIUS_METERS;
};

/**
 * An aircraft's wheels, from what was given: each leg as stiff as what it
 * carries asks for.
 * @param inputs The wheels
 * @param massKilograms The aircraft's mass
 * @param object The model their nodes are in, if they are nodes
 * @param toBody From the model's frame to the body's axes about the mass
 * @returns The wheels
 * @internal
 */
export const resolveWheels = (
  inputs: readonly WheelInput[],
  massKilograms: number,
  object: Object3D | null,
  toBody: (point: Vector3) => Vector3,
): AircraftWheel[] => {
  if (inputs.length > MOST_WHEELS) {
    throw new Error(
      `@aeronautic/flight-model: ${inputs.length} wheels, and an aircraft has at most ${MOST_WHEELS}. Give one for each bogie.`,
    );
  }

  const places = inputs.map(({ at }): Vec3 =>
    toBody(placeInModel(at, object)).toArray(),
  );
  const shares = standingShares(places);

  return inputs.map((input, index) => {
    const at = places[index];
    const isAhead = at[2] < 0;
    const travelMeters = Math.max(input.travelMeters ?? TRAVEL_METERS, 0.02);
    const standingMeters = travelMeters * STANDING_SHARE;
    const carriedKilograms = massKilograms * shares[index];
    const stiffness = (carriedKilograms * STANDARD_GRAVITY) / standingMeters;

    return {
      at,
      radiusMeters: radiusOf(input),
      travelMeters,
      standingMeters,
      stiffnessNewtonsPerMeter: stiffness,
      dampingNewtonSecondsPerMeter:
        2 * DAMPING_RATIO * Math.sqrt(stiffness * carriedKilograms),
      steerRadians: input.steerRadians ?? (isAhead ? STEER_RADIANS : 0),
      hasBrake: input.hasBrake ?? !isAhead,
    };
  });
};
