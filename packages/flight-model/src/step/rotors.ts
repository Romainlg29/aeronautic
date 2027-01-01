import { AIR_GAS_CONSTANT, standardAtmosphere } from "@aeronautic/core";
import { rotorLoads, type RotorLoads } from "../blades/rotorLoads";
import { clamp } from "../regime";
import { BLADES, STATE } from "../stateLayout";
import type { Aircraft, HelicopterRotor, HelicopterRotors } from "../types";
import { bladeWork } from "./blades";
import type { Flow } from "./flow";
import { ground } from "./ground";
import { force, found, mass, moment } from "./loads";

// A helicopter's two rotors, and the engines that turn them
// See docs/design/flight-model.md, "A helicopter"

/** The governor: the share of full power for a share of its speed lost */
const GOVERNOR_GAIN = 12;

/** Blades cut the ground's help off nearer than half their radius */
const LEAST_HEIGHT = 0.5;

const createLoads = (): RotorLoads => ({
  thrustNewtons: 0,
  torqueNewtonMeters: 0,
  inducedMetersPerSecond: 0,
  flapBackRadians: 0,
});

/**
 * What the rotors do in this step, and how the main one's disc is tilted from
 * its shaft.
 * @internal
 */
export const disc = {
  main: createLoads(),
  tail: createLoads(),

  /** How far it leans aft and to the right, and how far the wind would have it */
  aft: 0,
  right: 0,
  blownAft: 0,
  blownRight: 0,
};

/** What its engines burn: `forces` starts from none each time */
const burned = { kilogramsPerSecond: 0 };

const rotorState = {
  collectiveRadians: 0,
  rotorSpeedRadiansPerSecond: 0,
  alongMetersPerSecond: 0,
  throughMetersPerSecond: 0,
  densityKilogramsPerCubicMeter: 0,
  soundMetersPerSecond: 0,
};

/** The air at a hub, which the aircraft's own turn moves too */
const wind = { right: 0, up: 0, aft: 0 };

/** @hot */
const readWind = (flow: Flow, { at }: HelicopterRotor) => {
  wind.right = flow.right - flow.turnY * at[2] + flow.turnZ * at[1];
  wind.up = flow.up - flow.turnZ * at[0] + flow.turnX * at[2];
  wind.aft = flow.aft - flow.turnX * at[1] + flow.turnY * at[0];
};

/** Work out a rotor, the air at its hub split along its axis. @hot */
const turnRotor = (
  { shape, rotorSpeedRadiansPerSecond }: HelicopterRotor,
  share: number,
  against: number,
  target: RotorLoads,
) => {
  const { right, up, aft } = wind;
  const square = right * right + up * up + aft * aft;

  rotorState.rotorSpeedRadiansPerSecond = share * rotorSpeedRadiansPerSecond;
  rotorState.throughMetersPerSecond = -against;
  rotorState.alongMetersPerSecond = Math.sqrt(
    Math.max(square - against * against, 0),
  );
  rotorLoads(shape, rotorState, target);
};

/**
 * What the ground adds to the thrust, Cheeseman and Bennett's: less of it the
 * faster it leaves its own wash behind.
 * @hot
 */
const groundHelp = (hubMeters: number, radiusMeters: number): number => {
  const height = Math.max(
    (ground.heightMeters + hubMeters) / radiusMeters,
    LEAST_HEIGHT,
  );
  const drawn = Math.max(disc.main.inducedMetersPerSecond, 1);
  const passed = rotorState.alongMetersPerSecond / drawn;

  return 1 / (1 - 1 / (16 * height * height * (1 + passed * passed)));
};

/** @hot */
const runMain = (rotors: HelicopterRotors, flow: Flow, share: number) => {
  const { main } = rotors;

  readWind(flow, main);

  // Its axis leans by as much as its disc does
  const length = Math.sqrt(1 + disc.aft * disc.aft + disc.right * disc.right);
  const against =
    (wind.right * disc.right + wind.up + wind.aft * disc.aft) / length;

  turnRotor(main, share, against, disc.main);

  const flat = Math.sqrt(wind.right * wind.right + wind.aft * wind.aft);
  const blown = flat > 0.1 ? disc.main.flapBackRadians / flat : 0;

  disc.blownAft = blown * wind.aft;
  disc.blownRight = blown * wind.right;
  disc.main.thrustNewtons *= groundHelp(main.at[1], main.shape.radiusMeters);
};

/** The most the engines give in this air, watts. @hot */
const fullPower = (rotors: HelicopterRotors, flow: Flow): number => {
  if (mass.fuelKilograms <= 0) return 0;

  const rated = standardAtmosphere(rotors.ratedAltitudeMeters);
  const full =
    rated.pressurePascals / (AIR_GAS_CONSTANT * rated.temperatureKelvin);

  return (
    rotors.maxPowerWatts *
    Math.min(flow.densityKilogramsPerCubicMeter / full, 1)
  );
};

/** @hot */
const keepWork = (
  index: number,
  speed: number,
  collective: number,
  loads: RotorLoads,
) => {
  const to = index * BLADES.stride;

  bladeWork[to + BLADES.rotorSpeed] = speed;
  bladeWork[to + BLADES.pitch] = collective;
  bladeWork[to + BLADES.thrust] = loads.thrustNewtons;
  bladeWork[to + BLADES.power] = loads.torqueNewtonMeters * speed;
};

/** @hot */
const between = (
  { leastCollectiveRadians, mostCollectiveRadians }: HelicopterRotor,
  share: number,
): number =>
  leastCollectiveRadians +
  (mostCollectiveRadians - leastCollectiveRadians) * clamp(share, 0, 1);

/**
 * Run a helicopter's rotors for a step: what they lift, how the main one's
 * disc leans on toward where the stick has it, and how fast they turn.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @param slot Its state
 * @param deltaSeconds How long the step is
 * @hot
 * @internal
 */
export const runRotors = (
  { rotors }: Aircraft,
  flow: Flow,
  { state, at }: { state: Float64Array; at: number },
  deltaSeconds: number,
) => {
  if (!rotors) return;

  const { main, tail, turns } = rotors;
  const share = state[at + STATE.rotorShare];
  const speed = Math.max(share * main.rotorSpeedRadiansPerSecond, 0.1);
  const tailSpeed = share * tail.rotorSpeedRadiansPerSecond;
  const lever = between(main, state[at + STATE.throttle]);
  const pedals = between(tail, (1 - turns * state[at + STATE.yaw]) / 2);

  disc.aft = state[at + STATE.discAft];
  disc.right = state[at + STATE.discRight];
  rotorState.densityKilogramsPerCubicMeter = flow.densityKilogramsPerCubicMeter;
  rotorState.soundMetersPerSecond = 20.05 * Math.sqrt(flow.temperatureKelvin);
  rotorState.collectiveRadians = lever;
  runMain(rotors, flow, share);
  rotorState.collectiveRadians = pedals;
  readWind(flow, tail);
  turnRotor(tail, share, turns * wind.right, disc.tail);
  keepWork(0, speed, lever, disc.main);
  keepWork(1, tailSpeed, pedals, disc.tail);

  const needed =
    disc.main.torqueNewtonMeters * speed +
    disc.tail.torqueNewtonMeters * tailSpeed;
  const full = fullPower(rotors, flow);
  const given = clamp(
    needed + GOVERNOR_GAIN * (1 - share) * rotors.maxPowerWatts,
    0,
    full,
  );

  burned.kilogramsPerSecond = given * rotors.fuelKilogramsPerJoule;
  state[at + STATE.rotorShare] = clamp(
    share +
      ((given - needed) /
        (rotors.inertiaKilogramSquareMeters *
          speed *
          main.rotorSpeedRadiansPerSecond)) *
        deltaSeconds,
    0,
    1.3,
  );

  // The disc leans on by the air, and stays behind as the body turns
  const near = Math.min(deltaSeconds / rotors.lagSeconds, 1);
  const { cyclicRadians } = rotors;

  state[at + STATE.discAft] +=
    (state[at + STATE.pitch] * cyclicRadians + disc.blownAft - disc.aft) *
      near -
    flow.turnX * deltaSeconds;
  state[at + STATE.discRight] +=
    (state[at + STATE.roll] * cyclicRadians + disc.blownRight - disc.right) *
      near +
    flow.turnZ * deltaSeconds;
};

/**
 * Add what a helicopter's rotors push and turn it with.
 * @param aircraft The aircraft
 * @hot
 * @internal
 */
export const addRotors = ({ rotors }: Aircraft) => {
  if (!rotors) return;

  const { main, tail, turns, hubNewtonMetersPerRadian: hub } = rotors;
  const length = Math.sqrt(1 + disc.aft * disc.aft + disc.right * disc.right);
  const up = disc.main.thrustNewtons / length;
  const right = up * disc.right;
  const aft = up * disc.aft;
  const aside = turns * disc.tail.thrustNewtons;
  const { at } = main;
  const { at: behind } = tail;

  force[0] += right + aside;
  force[1] += up;
  force[2] += aft;
  moment[0] += at[1] * aft - at[2] * up + hub * disc.aft;
  moment[1] +=
    at[2] * right -
    at[0] * aft -
    turns * disc.main.torqueNewtonMeters +
    behind[2] * aside;
  moment[2] +=
    at[0] * up - at[1] * right - hub * disc.right - behind[1] * aside;
  found.thrust += disc.main.thrustNewtons;
  found.fuel += burned.kilogramsPerSecond;
};
