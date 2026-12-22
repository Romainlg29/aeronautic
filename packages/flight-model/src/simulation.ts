import type { Flight, FlightInput } from "@aeronautic/core";
import { type Object3D, Quaternion, Vector3 } from "three";
import {
  CONTROL,
  CONTROL_STRIDE,
  RESULT,
  STATE,
  STATE_STRIDE,
  type Air,
} from "./dynamics";
import { Fleet, OUTPUT_STRIDE, type Placement } from "./fleet";
import type { FromWorker, ToWorker } from "./protocol";
import type { Aircraft, Vec3 } from "./types";

// The aircraft from the page: told what to do, flown on, and read
//
// Without a worker `update` flies them there and then. With one it sends the
// frame off and shows the last one back, so what is drawn is a frame behind,
// and the page's thread does nothing but copy a few numbers

const DEG = Math.PI / 180;

/** What an aircraft is told: the flight's own controls */
export type PilotInput = Pick<
  FlightInput,
  "throttle" | "pitch" | "roll" | "yaw" | "flaps" | "airbrake" | "gear"
>;

/**
 * Where an aircraft starts.
 */
export type Placed = {
  /** Its model's origin in the world, metres */
  position?: Vec3;

  /** Along where it points, metres a second */
  airspeedMPerS?: number;

  /** Which way it goes: nose right of the world's -z, degrees */
  headingDeg?: number;

  /** Nose up and right wing down, degrees */
  pitchDeg?: number;
  bankDeg?: number;

  throttle?: number;
};

/**
 * How to fly them.
 */
export type SimulationOptions = {
  aircraft: Aircraft | readonly Aircraft[];

  /** The day. Standard, still, with sea level at the world's y = 0 */
  air?: Partial<Air>;

  /** Steps a second. 240 by default */
  stepHz?: number;

  /**
   * A worker to fly them in: a file of yours that imports
   * `@aeronautic/flight-model/worker`. Left out, they fly on the page's
   * thread. The simulation ends it when disposed of
   */
  worker?: Worker | (() => Worker);
};

// A frame longer than this is a tab coming back, not a flight
const LONGEST_FRAME_S = 0.1;

const scratch_offset = new Vector3();
const scratch_attitude = new Quaternion();
const scratch_turn = new Quaternion();
const scratch_frame = new Quaternion();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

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
 * Aircraft in flight.
 */
export class Simulation {
  readonly aircraft: readonly Aircraft[];

  /** The day: write it, and the next frame flies in it */
  readonly air: Air;

  /** Whether the worker's buffers are shared rather than handed over */
  readonly shared: boolean;

  /** How long the last frame took to fly, milliseconds, wherever it was */
  tookMs = 0;

  private readonly _inputs: Float64Array;
  private readonly _output: Float64Array;
  private readonly _fleet: Fleet | null;
  private readonly _worker: Worker | null;
  private _placements: Placement[] = [];
  private _waiting_s = 0;

  // The buffers that go across, or null while the worker has them
  private _across: { controls: Float64Array; output: Float64Array } | null =
    null;

  constructor(options: SimulationOptions) {
    const { aircraft, worker } = options;
    const list = Array.isArray(aircraft)
      ? [...(aircraft as readonly Aircraft[])]
      : [aircraft as Aircraft];
    const count = list.length;
    const step_hz = Math.max(options.stepHz ?? 240, 30);

    this.aircraft = list;
    this.air = {
      temperatureOffsetK: 0,
      wind: [0, 0, 0],
      seaLevelY: 0,
      ...options.air,
    };

    this._inputs = new Float64Array(count * CONTROL_STRIDE);
    this._output = new Float64Array(count * OUTPUT_STRIDE);

    this.shared =
      worker !== undefined &&
      typeof SharedArrayBuffer !== "undefined" &&
      globalThis.crossOriginIsolated === true;

    if (worker === undefined) {
      this._worker = null;
      this._fleet = new Fleet(list, this.air, step_hz);
    } else {
      this._fleet = null;
      this._worker = typeof worker === "function" ? worker() : worker;
      this._across = {
        controls: numbers(count * CONTROL_STRIDE, this.shared),
        output: numbers(count * OUTPUT_STRIDE, this.shared),
      };
      this._worker.addEventListener("message", this.received);
      this.send(
        { type: "start", aircraft: list, air: this.air, stepHz: step_hz },
        [],
      );
    }

    for (let index = 0; index < count; index++) this.place({}, index);
  }

  /**
   * Put an aircraft somewhere, flying: at its start, or to fly again.
   * @param placed Where and how fast
   * @param index Which aircraft
   */
  place(placed: Placed, index = 0) {
    const {
      position = [0, 0, 0],
      airspeedMPerS: airspeed_m_s = 200,
      headingDeg: heading = 0,
      pitchDeg: pitch = 0,
      bankDeg: bank = 0,
      throttle = 0.6,
    } = placed;

    const attitude = scratch_attitude
      .setFromAxisAngle(Y, -heading * DEG)
      .multiply(scratch_turn.setFromAxisAngle(X, pitch * DEG))
      .multiply(scratch_turn.setFromAxisAngle(Z, -bank * DEG));

    const state = Array.from({ length: STATE_STRIDE }, () => 0);

    attitude.toArray(state, STATE.attitude);

    // Its model's origin is where it was put; its mass, a little off it
    this.offset(index, attitude, scratch_offset);
    state[0] = position[0] + scratch_offset.x;
    state[1] = position[1] + scratch_offset.y;
    state[2] = position[2] + scratch_offset.z;

    scratch_offset.set(0, 0, -airspeed_m_s).applyQuaternion(attitude);
    scratch_offset.toArray(state, STATE.velocity);

    for (let axis = 0; axis < 3; axis++)
      state[STATE.velocity + axis] += this.air.wind[axis];

    state[STATE.throttle] = throttle;

    this._inputs.fill(0, index * CONTROL_STRIDE, (index + 1) * CONTROL_STRIDE);
    this.input({ throttle }, index);

    if (this._fleet) this._fleet.place({ index, state });
    else this._placements.push({ index, state });

    // Seen there at once, not once the worker answers
    this._output.fill(0, index * OUTPUT_STRIDE, (index + 1) * OUTPUT_STRIDE);
    this._output.set(state, index * OUTPUT_STRIDE);
    this._output[index * OUTPUT_STRIDE + STATE_STRIDE] = airspeed_m_s;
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

      if (value !== undefined && offset !== undefined && Number.isFinite(value))
        this._inputs[index * CONTROL_STRIDE + offset] = value;
    }
  }

  /**
   * Fly on by a frame. Call it once a frame, before reading anything.
   * @param delta_s How long the frame is
   */
  update(delta_s: number) {
    const frame_s = Math.min(Math.max(delta_s, 0), LONGEST_FRAME_S);

    if (this._fleet) {
      const began = performance.now();

      this._fleet.advance(frame_s, this._inputs, this._output);
      this.tookMs = performance.now() - began;

      return;
    }

    // A worker still busy is sent the time it missed with the next
    this._waiting_s = Math.min(this._waiting_s + frame_s, LONGEST_FRAME_S);

    if (!this._across) return;

    const { controls, output } = this._across;

    controls.set(this._inputs);
    this._across = null;

    this.send(
      {
        type: "advance",
        deltaS: this._waiting_s,
        air: this.air,
        placements: this._placements,
        controls,
        output,
      },
      this.shared ? [] : [controls.buffer, output.buffer as ArrayBuffer],
    );

    this._waiting_s = 0;
    this._placements = [];
  }

  /**
   * Put a model where its aircraft is.
   * @param object What to move: in the world, or under something that does not
   * @param index Which aircraft
   */
  pose(object: Object3D, index = 0) {
    const at = index * OUTPUT_STRIDE;
    const { frame } = this.aircraft[index];

    scratch_attitude.fromArray(this._output, at + STATE.attitude);
    this.offset(index, scratch_attitude, scratch_offset);

    object.position.fromArray(this._output, at).sub(scratch_offset);

    // The body's axes are three's, and a model that faces another way is
    // turned by how it faces
    object.quaternion
      .copy(scratch_attitude)
      .multiply(scratch_frame.fromArray(frame).invert());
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
      airspeedMPerS: output[from + RESULT.airspeed],
      angleOfAttackRad: output[from + RESULT.angleOfAttack],
      sideslipRad: output[from + RESULT.sideslip],
      loadFactor: output[from + RESULT.loadFactor],
      pitchRateRadPerS: output[at + STATE.turn],
      yawRateRadPerS: -output[at + STATE.turn + 1],
      rollRateRadPerS: -output[at + STATE.turn + 2],
      throttle: output[at + STATE.throttle],
      pitch: output[at + STATE.pitch],
      roll: output[at + STATE.roll],
      yaw: output[at + STATE.yaw],
      flaps: output[at + STATE.flaps],
      airbrake: output[at + STATE.airbrake],
      gear: output[at + STATE.gear],
      altitudeM: output[at + 1] - this.air.seaLevelY,
      temperatureOffsetK: this.air.temperatureOffsetK,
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
   * From the model's origin to the centre of mass, in the world.
   * @param index Which aircraft
   * @param attitude Its attitude
   * @param target Written
   */
  private offset(index: number, attitude: Quaternion, target: Vector3) {
    const { centreOfMass: centre, frame } = this.aircraft[index];

    target
      .fromArray(centre)
      .applyQuaternion(scratch_frame.fromArray(frame).invert())
      .applyQuaternion(attitude);
  }

  private send(message: ToWorker, transfer: Transferable[]) {
    this._worker?.postMessage(message, transfer);
  }

  private readonly received = ({ data }: MessageEvent<FromWorker>) => {
    this._across = { controls: data.controls, output: data.output };
    this.tookMs = data.tookMs;

    // Put somewhere since it was sent: where it was put stands
    for (let index = 0; index < this.aircraft.length; index++) {
      if (this._placements.some((placement) => placement.index === index))
        continue;

      const at = index * OUTPUT_STRIDE;

      this._output.set(data.output.subarray(at, at + OUTPUT_STRIDE), at);
    }
  };
}
