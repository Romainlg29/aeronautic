import {
  CONTROL_STRIDE,
  RESULT_STRIDE,
  STATE,
  STATE_STRIDE,
  type Air,
} from "./stateLayout";
import { stepAircraft, type AircraftSlot } from "./dynamics";
import { Gusts } from "./step/gusts";
import { clearScrapes } from "./step/scrape";
import type { Aircraft, BodyContacts } from "./types";

// Many aircraft, stepped together, off any clock of their own
// See docs/design/flight-model.md

/**
 * What is handed to whoever draws them: a state, then what came of it
 * @internal
 */
export const OUTPUT_STRIDE = STATE_STRIDE + RESULT_STRIDE;

/**
 * An aircraft put somewhere: which, then its whole state
 * @internal
 */
export type Placement = { index: number; state: number[] };

/**
 * What an aircraft carries from now on: which, then its loads added up
 * @internal
 */
export type Loading = {
  index: number;
  loads: Float64Array | null;

  /** What of it the ground can touch with all of that on */
  contacts: BodyContacts | null;
};

/**
 * The aircraft and their states, wherever they are stepped.
 * @internal
 */
export class Fleet {
  readonly aircraft: Aircraft[];
  readonly air: Air;

  protected readonly _stepSeconds: number;
  protected readonly _state: Float64Array;
  protected readonly _before: Float64Array;
  protected readonly _results: Float64Array;
  protected readonly _slot: AircraftSlot;
  protected readonly _carried: (Float64Array | null)[];
  protected readonly _contacts: (BodyContacts | null)[];
  protected readonly _gusts: Gusts[];
  protected _leftSeconds = 0;

  constructor(aircraft: Aircraft[], air: Air, stepHertz: number) {
    this.aircraft = aircraft;
    this.air = air;
    this._stepSeconds = 1 / stepHertz;
    this._state = new Float64Array(aircraft.length * STATE_STRIDE);
    this._before = new Float64Array(aircraft.length * STATE_STRIDE);
    this._results = new Float64Array(aircraft.length * RESULT_STRIDE);
    this._gusts = aircraft.map((_unused, index) => new Gusts(index + 1));
    this._slot = {
      state: this._state,
      at: 0,
      controls: new Float64Array(0),
      from: 0,
      results: this._results,
      to: 0,
      carried: null,
      contacts: null,
      gusts: this._gusts[0],
    };
    this._carried = aircraft.map(() => null);
    this._contacts = aircraft.map(({ contacts }) => contacts);

    for (let index = 0; index < aircraft.length; index++) {
      this._state[index * STATE_STRIDE + STATE.attitude + 3] = 1;
    }

    this._before.set(this._state);
  }

  /**
   * Put an aircraft somewhere.
   * @param placement Which, and its state
   */
  place({ index, state }: Placement) {
    this._state.set(state, index * STATE_STRIDE);
    this._before.set(state, index * STATE_STRIDE);
  }

  /**
   * Load an aircraft, or unload it.
   * @param loading Which, and what it carries
   */
  carry({ index, loads, contacts }: Loading) {
    this._carried[index] = loads;
    this._contacts[index] = contacts;
  }

  /**
   * Fly them all on.
   * @param deltaSeconds How long
   * @param controls What each is told, `CONTROL_STRIDE` numbers each
   * @param output Written: `OUTPUT_STRIDE` numbers each
   */
  advance(deltaSeconds: number, controls: Float64Array, output: Float64Array) {
    const stepSeconds = this._stepSeconds;

    this._slot.controls = controls;

    this._leftSeconds += deltaSeconds;

    if (this._leftSeconds >= stepSeconds) {
      for (let index = 0; index < this.aircraft.length; index++) {
        clearScrapes(this._results, index * RESULT_STRIDE);
      }
    }

    while (this._leftSeconds >= stepSeconds) {
      this._leftSeconds -= stepSeconds;
      this._before.set(this._state);

      for (let index = 0; index < this.aircraft.length; index++) {
        this._slot.at = index * STATE_STRIDE;
        this._slot.from = index * CONTROL_STRIDE;
        this._slot.to = index * RESULT_STRIDE;
        this._slot.gusts = this._gusts[index];
        this._slot.carried = this._carried[index];
        this._slot.contacts = this._contacts[index];
        stepAircraft(this.aircraft[index], this._slot, this.air, stepSeconds);
      }
    }

    this.write(this._leftSeconds / stepSeconds, output);
  }

  /**
   * Write every aircraft out, between its last two steps.
   * @param share How far to the last, 0 to 1
   * @param output Where to
   */
  protected write(share: number, output: Float64Array) {
    const now = this._state;
    const then = this._before;

    for (let index = 0; index < this.aircraft.length; index++) {
      const from = index * STATE_STRIDE;
      const to = index * OUTPUT_STRIDE;

      // Steps are a degree or two apart at most, the attitude's four numbers
      // on the same side: mixed straight, and brought back to length
      let length = 0;

      for (let k = 0; k < STATE_STRIDE; k++) {
        const value = then[from + k] + (now[from + k] - then[from + k]) * share;

        output[to + k] = value;

        if (k >= STATE.attitude && k < STATE.attitude + 4) {
          length += value * value;
        }
      }

      length = Math.sqrt(length) || 1;

      for (let k = STATE.attitude; k < STATE.attitude + 4; k++) {
        output[to + k] /= length;
      }

      for (let k = 0; k < RESULT_STRIDE; k++) {
        output[to + STATE_STRIDE + k] =
          this._results[index * RESULT_STRIDE + k];
      }
    }
  }
}
