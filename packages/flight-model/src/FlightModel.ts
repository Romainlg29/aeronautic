import {
  pickSettings,
  takeSettings,
  type Flight,
  type FlightInput,
} from "@aeronautic/core";
import { type Object3D, Quaternion, Vector3 } from "three";
import {
  BLADES,
  CONTROL,
  CONTROL_STRIDE,
  GROUND,
  RESULT,
  STATE,
  STATE_STRIDE,
  WHEEL,
  type Air,
} from "./stateLayout";
import { type Carried, sumLoads } from "./capture/additions";
import { Fleet, type Loading, OUTPUT_STRIDE, type Placement } from "./Fleet";
import type { FromWorker, ToWorker } from "./protocol";
import { type Placed, startOf } from "./placed";
import type { Aircraft, Vec3 } from "./types";

// The aircraft from the page: told what to do, flown on, and read
// See docs/design/flight-model.md

const RADIANS_PER_DEGREE = Math.PI / 180;

/** What an aircraft is told: the flight's own controls */
export type PilotInput = Pick<
  FlightInput,
  "throttle" | "pitch" | "roll" | "yaw" | "flaps" | "airbrake" | "gear"
> & {
  /** The wheels' brakes, 0 to 1 */
  brake: number;
};

/**
 * The day they fly in. Each one left out is at its default: a standard, still
 * one, with sea level at the world's y = 0, no ground, and a dry one.
 */
export type FlightModelSettings = Partial<Air & { groundY: GroundY | null }>;

/**
 * How high the ground is, world y, metres: a flat runway's, or what your
 * terrain has at a point, asked three times a frame for each aircraft.
 */
export type GroundY = number | ((x: number, z: number) => number);

/**
 * Where to write how a wheel stands, as a `<Tire>`'s ref has it.
 */
export type WheelContact = {
  isOnGround?: boolean;

  /** What it carries: the last, once it is off the ground */
  loadNewtons?: number;

  /** How far up its leg is from where the model has it: down if negative */
  travelMeters?: number;
};

/**
 * Where to write what a propeller or a rotor does, by the names `<Rotor>` of
 * `@aeronautic/rotor` and the sounds of `@aeronautic/engine-sound` take.
 */
export type BladeState = {
  rotorSpeedRadiansPerSecond?: number;
  bladePitchRadians?: number;
  thrustNewtons?: number;
  shaftPowerWatts?: number;
};

/**
 * How to fly them.
 */
export type FlightModelOptions = FlightModelSettings & {
  aircraft: Aircraft | readonly Aircraft[];

  /** Steps a second. 240 by default */
  stepHertz?: number;

  /**
   * A worker to fly them in: a file of yours that imports
   * `@aeronautic/flight-model/worker`. Left out, they fly on the page's
   * thread. The model ends it when disposed of
   */
  worker?: Worker | (() => Worker);
};

// A frame longer than this is a tab coming back, not a flight
const LONGEST_FRAME_SECONDS = 0.1;

/** How far apart the terrain is asked for its slope */
const SLOPE_METERS = 2;

const scratchOffset = new Vector3();
const scratchAttitude = new Quaternion();
const scratchTurn = new Quaternion();
const scratchFrame = new Quaternion();
const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);

/**
 * A buffer of numbers, shared where the page may.
 * @param length How many
 * @param shared Whether to share it
 * @returns The numbers
 */
const numbers = (length: number, shared: boolean): Float64Array =>
  shared
    ? new Float64Array(new SharedArrayBuffer(length * 8))
    : new Float64Array(length);

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultFlightModelSettings } from "@aeronautic/flight-model";
 *
 * console.log(defaultFlightModelSettings().seaLevelY); // 0
 * ```
 */
export const defaultFlightModelSettings =
  (): Required<FlightModelSettings> => ({
    temperatureOffsetKelvin: 0,
    windMetersPerSecond: [0, 0, 0],
    seaLevelY: 0,
    groundFriction: 0.7,
    gustMetersPerSecond: 0,
    groundY: null,
  });

/**
 * Aircraft in flight.
 * @example
 * ```tsx
 * import { type Aircraft, FlightModel } from "@aeronautic/flight-model";
 *
 * declare const aircraft: Aircraft;
 *
 * const model = new FlightModel({ aircraft });
 *
 * model.input({ throttle: 1, pitch: 0.2 });
 * model.update(1 / 60);
 * ```
 */
export class FlightModel {
  readonly aircraft: readonly Aircraft[];

  protected _settings: FlightModelSettings;

  /** The day it flies in, every setting filled in. `setSettings` changes it */
  readonly air: Readonly<Air>;

  /** The ground under it, or null for none. `setSettings` changes it */
  groundY: GroundY | null;

  /** Whether the worker's buffers are shared rather than handed over */
  readonly shared: boolean;

  /** How long the last frame took to fly, milliseconds, wherever it was */
  tookMilliseconds = 0;

  protected readonly _inputs: Float64Array;
  protected readonly _output: Float64Array;
  protected readonly _fleet: Fleet | null;
  protected readonly _worker: Worker | null;
  protected _placements: Placement[] = [];
  protected _loadings: Loading[] = [];
  protected _waitingSeconds = 0;

  // The buffers that go across, or null while the worker has them
  protected _across: { controls: Float64Array; output: Float64Array } | null =
    null;

  constructor(options: FlightModelOptions) {
    const { aircraft, worker } = options;
    const list = Array.isArray(aircraft)
      ? [...(aircraft as readonly Aircraft[])]
      : [aircraft as Aircraft];
    const count = list.length;
    const stepHertz = Math.max(options.stepHertz ?? 240, 30);

    this.aircraft = list;

    const defaults = defaultFlightModelSettings();
    const { groundY, ...air } = takeSettings(defaults, options);

    this.air = air;
    this.groundY = groundY;
    this._settings = pickSettings(defaults, options);

    this._inputs = new Float64Array(count * CONTROL_STRIDE);
    this._output = new Float64Array(count * OUTPUT_STRIDE);

    this.shared =
      worker !== undefined &&
      typeof SharedArrayBuffer !== "undefined" &&
      globalThis.crossOriginIsolated;

    if (worker === undefined) {
      this._worker = null;
      this._fleet = new Fleet(list, this.air, stepHertz);
    } else {
      this._fleet = null;
      this._worker = typeof worker === "function" ? worker() : worker;
      this._across = {
        controls: numbers(count * CONTROL_STRIDE, this.shared),
        output: numbers(count * OUTPUT_STRIDE, this.shared),
      };
      this._worker.addEventListener("message", this.received);
      this.send(
        { type: "start", aircraft: list, air: this.air, stepHertz },
        [],
      );
    }

    for (let index = 0; index < count; index++) this.place({}, index);
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<FlightModelSettings> {
    return this._settings;
  }

  /**
   * Change the day, from the next step. It replaces every setting: one left
   * out goes back to its default.
   * @param settings The settings
   */
  setSettings(settings: FlightModelSettings) {
    const defaults = defaultFlightModelSettings();
    const { groundY, ...air } = takeSettings(defaults, settings);

    this._settings = pickSettings(defaults, settings);
    this.groundY = groundY;

    // In place: the fleet flies in this very object
    Object.assign(this.air, air);
  }

  /**
   * Put an aircraft somewhere, flying: at its start, or to fly again.
   * @param placed Where and how fast
   * @param index Which aircraft
   */
  place(placed: Placed, index = 0) {
    const {
      position,
      isOnGround,
      airspeedMetersPerSecond,
      throttle,
      ...start
    } = startOf(this.aircraft[index], placed);
    const attitude = scratchAttitude
      .setFromAxisAngle(AXIS_Y, -start.headingDegrees * RADIANS_PER_DEGREE)
      .multiply(
        scratchTurn.setFromAxisAngle(
          AXIS_X,
          start.pitchDegrees * RADIANS_PER_DEGREE,
        ),
      )
      .multiply(
        scratchTurn.setFromAxisAngle(
          AXIS_Z,
          -start.bankDegrees * RADIANS_PER_DEGREE,
        ),
      );

    const state = Array.from({ length: STATE_STRIDE }, () => 0);

    attitude.toArray(state, STATE.attitude);

    // Its model's origin is where it was put; its mass, a little off it
    this.offset(index, attitude, scratchOffset);
    state[0] = position[0] + scratchOffset.x;
    state[1] = position[1] + scratchOffset.y;
    state[2] = position[2] + scratchOffset.z;

    scratchOffset.set(0, 0, -airspeedMetersPerSecond).applyQuaternion(attitude);
    scratchOffset.toArray(state, STATE.velocity);

    if (isOnGround) {
      state[1] =
        this.groundAt(position[0], position[2]) + this.standingHeight(index);
      state[STATE.gear] = 1;
    } else {
      for (let axis = 0; axis < 3; axis++) {
        state[STATE.velocity + axis] += this.air.windMetersPerSecond[axis];
      }
    }

    state[STATE.throttle] = throttle;
    state[STATE.rotorShare] = start.rotorShare;
    state[STATE.burned] = this.burnedBy(index, placed.fuelKilograms);

    this._inputs.fill(0, index * CONTROL_STRIDE, (index + 1) * CONTROL_STRIDE);
    this.input({ throttle, gear: isOnGround ? 1 : 0 }, index);

    if (this._fleet) this._fleet.place({ index, state });
    else this._placements.push({ index, state });

    // Seen there at once, not once the worker answers
    this._output.fill(0, index * OUTPUT_STRIDE, (index + 1) * OUTPUT_STRIDE);
    this._output.set(state, index * OUTPUT_STRIDE);
    this._output[index * OUTPUT_STRIDE + STATE_STRIDE] =
      airspeedMetersPerSecond;
  }

  /**
   * Tell an aircraft what to do. It keeps what it was last told.
   * @param input The controls to change
   * @param index Which aircraft
   */
  input(input: Partial<PilotInput>, index = 0) {
    for (const key in input) {
      const value = input[key as keyof PilotInput];
      const offset = CONTROL[key as keyof typeof CONTROL];

      if (
        value !== undefined &&
        offset !== undefined &&
        Number.isFinite(value)
      ) {
        this._inputs[index * CONTROL_STRIDE + offset] = value;
      }
    }
  }

  /**
   * Say what an aircraft carries or has open, from the next step: what it was
   * captured with, by name. It replaces what it carried. Their drag is added
   * where it pulls, and their weight, if `flight-capture` was told it.
   * @param carried How much of each, 0 to 1: `{ "bay open": 1 }`
   * @param index Which aircraft
   */
  carry(carried: Carried, index = 0) {
    const airframe = this.aircraft[index].captured;
    const captured = airframe?.data.additions ?? [];
    const additions = Object.entries(carried).map(([name, amount]) => {
      const addition = captured.find((each) => each.name === name);

      if (!addition) {
        const names = captured.map((each) => JSON.stringify(each.name));

        throw new Error(
          `@aeronautic/flight-model: nothing was captured as "${name}". Name one of [${names.join(", ")}], or capture the model again with it in \`flight-capture --states\`.`,
        );
      }

      return [addition, amount] as const;
    });
    const loading = {
      index,
      loads:
        additions.length > 0
          ? sumLoads(additions, airframe?.fromCaptured)
          : null,
    };

    if (this._fleet) this._fleet.carry(loading);
    else this._loadings.push(loading);
  }

  /**
   * Fly on by a frame. Call it once a frame, before reading anything.
   * @param deltaSeconds How long the frame is
   */
  update(deltaSeconds: number) {
    const frameSeconds = Math.min(
      Math.max(deltaSeconds, 0),
      LONGEST_FRAME_SECONDS,
    );

    if (this.groundY !== null) this.layGround(this.groundY);

    if (this._fleet) {
      const began = performance.now();

      this._fleet.advance(frameSeconds, this._inputs, this._output);
      this.tookMilliseconds = performance.now() - began;

      return;
    }

    // A worker still busy is sent the time it missed with the next
    this._waitingSeconds = Math.min(
      this._waitingSeconds + frameSeconds,
      LONGEST_FRAME_SECONDS,
    );

    if (!this._across) return;

    const { controls, output } = this._across;

    controls.set(this._inputs);
    this._across = null;

    this.send(
      {
        type: "advance",
        deltaSeconds: this._waitingSeconds,
        air: this.air,
        placements: this._placements,
        loadings: this._loadings,
        controls,
        output,
      },
      this.shared ? [] : [controls.buffer, output.buffer as ArrayBuffer],
    );

    this._waitingSeconds = 0;
    this._placements = [];
    this._loadings = [];
  }

  /**
   * Put a model where its aircraft is.
   * @param object What to move: in the world, or under something that does not
   * @param index Which aircraft
   */
  pose(object: Object3D, index = 0) {
    const at = index * OUTPUT_STRIDE;
    const { frame } = this.aircraft[index];

    scratchAttitude.fromArray(this._output, at + STATE.attitude);
    this.offset(index, scratchAttitude, scratchOffset);

    object.position.fromArray(this._output, at).sub(scratchOffset);

    // The body's axes are three's, and a model that faces another way is
    // turned by how it faces
    object.quaternion
      .copy(scratchAttitude)
      .multiply(scratchFrame.fromArray(frame).invert());
  }

  /**
   * Write a flight from an aircraft, for everything that reads one: the
   * plumes, the vapour, the trails and the control surfaces. The stick and
   * the pedals it is given are where the controls have got to, so the
   * surfaces and nozzles drawn are those that turn it.
   * @param flight The flight
   * @param index Which aircraft
   */
  write(flight: Flight, index = 0) {
    const at = index * OUTPUT_STRIDE;
    const from = at + STATE_STRIDE;
    const output = this._output;

    flight.set({
      airspeedMetersPerSecond: output[from + RESULT.airspeed],
      angleOfAttackRadians: output[from + RESULT.angleOfAttack],
      sideslipRadians: output[from + RESULT.sideslip],
      loadFactor: output[from + RESULT.loadFactor],
      pitchRateRadiansPerSecond: output[at + STATE.turn],
      yawRateRadiansPerSecond: -output[at + STATE.turn + 1],
      rollRateRadiansPerSecond: -output[at + STATE.turn + 2],
      throttle: output[at + STATE.throttle],
      pitch: output[at + STATE.pitch],
      roll: output[at + STATE.roll],
      yaw: output[at + STATE.yaw],
      flaps: output[at + STATE.flaps],
      airbrake: output[at + STATE.airbrake],
      gear: output[at + STATE.gear],
      altitudeMeters: output[at + 1] - this.air.seaLevelY,
      gustUpMetersPerSecond: output[from + RESULT.gustUp],
      gustRightMetersPerSecond: output[from + RESULT.gustRight],
      temperatureOffsetKelvin: this.air.temperatureOffsetKelvin,
    });
  }

  /**
   * One of an aircraft's numbers, as it was last flown.
   * @param name What: a `RESULT`, newtons, metres a second and radians
   * @param index Which aircraft
   * @returns The number
   */
  read(
    name: Exclude<keyof typeof RESULT, "moment" | "nozzleMoment">,
    index = 0,
  ): number {
    return this._output[index * OUTPUT_STRIDE + STATE_STRIDE + RESULT[name]];
  }

  /**
   * Write how a wheel stands on the ground: to a `<Tire>`'s ref, whose smoke
   * then follows it, or to whatever moves the model's legs.
   * @param target Written
   * @param wheel Which wheel, in the order of the aircraft's `wheels`
   * @param index Which aircraft
   */
  writeWheel(target: WheelContact, wheel: number, index = 0) {
    const at =
      index * OUTPUT_STRIDE + STATE_STRIDE + WHEEL.first + wheel * WHEEL.stride;
    const load = this._output[at + WHEEL.load];

    target.isOnGround = load > 0;
    target.travelMeters = this._output[at + WHEEL.travel];
    if (load > 0) target.loadNewtons = load;
  }

  /**
   * Write what a propeller does: how fast it turns, its blades' pitch, what it
   * pulls with and the power that takes.
   * @param target Written
   * @param propeller Which, in the order of the aircraft's `propellers`. A
   *   helicopter's main rotor is 0, and its tail rotor 1
   * @param index Which aircraft
   */
  writeBlades(target: BladeState, propeller: number, index = 0) {
    const at =
      index * OUTPUT_STRIDE +
      STATE_STRIDE +
      BLADES.first +
      propeller * BLADES.stride;

    target.rotorSpeedRadiansPerSecond = this._output[at + BLADES.rotorSpeed];
    target.bladePitchRadians = this._output[at + BLADES.pitch];
    target.thrustNewtons = this._output[at + BLADES.thrust];
    target.shaftPowerWatts = this._output[at + BLADES.power];
  }

  /**
   * How much of the turn about each axis the nozzles are making.
   * @param index Which aircraft
   * @returns Nose up, nose right and right wing down, newton metres: the
   *   nozzles' and everything's
   */
  moments(index = 0): { nozzles: Vec3; all: Vec3 } {
    const from = index * OUTPUT_STRIDE + STATE_STRIDE;
    const three = (offset: number): Vec3 => [
      this._output[from + offset],
      -this._output[from + offset + 1],
      -this._output[from + offset + 2],
    ];

    return { nozzles: three(RESULT.nozzleMoment), all: three(RESULT.moment) };
  }

  /** Stop, and end the worker */
  dispose() {
    this._worker?.removeEventListener("message", this.received);
    this._worker?.terminate();
  }

  /**
   * The ground's height somewhere.
   * @param x In the world
   * @param z And there
   * @returns World y
   */
  protected groundAt(x: number, z: number): number {
    const { groundY } = this;

    if (groundY === null) {
      throw new Error(
        "@aeronautic/flight-model: `isOnGround` needs a ground to stand on. Set `groundY`, 0 for a runway at y = 0.",
      );
    }

    return typeof groundY === "number" ? groundY : groundY(x, z);
  }

  /**
   * What an aircraft has burned to have so much fuel left.
   * @param index Which aircraft
   * @param left The fuel, or undefined for all of it
   * @returns Kilograms
   */
  protected burnedBy(index: number, left?: number): number {
    const { fuelKilograms: full } = this.aircraft[index];

    if (left === undefined || full === null) return 0;

    return Math.min(Math.max(full - left, 0), full);
  }

  /**
   * How high an aircraft's mass is above the ground, standing.
   * @param index Which aircraft
   * @returns Metres
   */
  protected standingHeight(index: number): number {
    const { wheels } = this.aircraft[index];

    if (wheels.length === 0) {
      throw new Error(
        "@aeronautic/flight-model: `isOnGround` needs wheels to stand on. Give `wheels` to `createAircraft` or `buildAircraft`.",
      );
    }

    return Math.max(
      ...wheels.map(({ at, radiusMeters }) => radiusMeters - at[1]),
    );
  }

  /**
   * Lay a plane on the ground under each aircraft, for the steps of a frame.
   * @param groundY The ground
   * @hot
   */
  protected layGround(groundY: GroundY) {
    for (let index = 0; index < this.aircraft.length; index++) {
      const to = index * CONTROL_STRIDE;
      const x = this._output[index * OUTPUT_STRIDE];
      const z = this._output[index * OUTPUT_STRIDE + 2];
      let y = 0;
      let slopeX = 0;
      let slopeZ = 0;

      if (typeof groundY === "number") {
        y = groundY;
      } else {
        y = groundY(x, z);
        slopeX = (groundY(x + SLOPE_METERS, z) - y) / SLOPE_METERS;
        slopeZ = (groundY(x, z + SLOPE_METERS) - y) / SLOPE_METERS;
      }

      const up = 1 / Math.sqrt(1 + slopeX * slopeX + slopeZ * slopeZ);

      this._inputs[to + GROUND.normal] = -slopeX * up;
      this._inputs[to + GROUND.normal + 1] = up;
      this._inputs[to + GROUND.normal + 2] = -slopeZ * up;
      this._inputs[to + GROUND.constant] = (slopeX * x + slopeZ * z - y) * up;
    }
  }

  /**
   * From the model's origin to the centre of mass, in the world.
   * @param index Which aircraft
   * @param attitude Its attitude
   * @param target Written
   */
  protected offset(index: number, attitude: Quaternion, target: Vector3) {
    const { centreOfMass: centre, frame } = this.aircraft[index];

    target
      .fromArray(centre)
      .applyQuaternion(scratchFrame.fromArray(frame).invert())
      .applyQuaternion(attitude);
  }

  protected send(message: ToWorker, transfer: Transferable[]) {
    this._worker?.postMessage(message, transfer);
  }

  protected readonly received = ({ data }: MessageEvent<FromWorker>) => {
    this._across = { controls: data.controls, output: data.output };
    this.tookMilliseconds = data.tookMilliseconds;

    // Put somewhere since it was sent: where it was put stands
    for (let index = 0; index < this.aircraft.length; index++) {
      if (this._placements.some((placement) => placement.index === index)) {
        continue;
      }

      const at = index * OUTPUT_STRIDE;

      this._output.set(data.output.subarray(at, at + OUTPUT_STRIDE), at);
    }
  };
}
