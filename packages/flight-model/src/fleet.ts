import {
  CONTROL_STRIDE,
  RESULT_STRIDE,
  STATE,
  STATE_STRIDE,
  step_aircraft,
  type Air,
} from "./dynamics";
import type { Aircraft } from "./types";

// Many aircraft, stepped together, off any clock of their own
//
// Time comes in frames of any length and goes out in whole steps, so the
// flight is the same at 30 frames a second as at 144. What is left of a frame
// is made up by drawing between the last two steps

/** What is handed to whoever draws them: a state, then what came of it */
export const OUTPUT_STRIDE = STATE_STRIDE + RESULT_STRIDE;

/** An aircraft put somewhere: which, then its whole state */
export type Placement = { index: number; state: number[] };

/**
 * The aircraft and their states, wherever they are stepped.
 */
export class Fleet {
  readonly aircraft: Aircraft[];
  readonly air: Air;

  private readonly _step_s: number;
  private readonly _state: Float64Array;
  private readonly _before: Float64Array;
  private readonly _results: Float64Array;
  private _left_s = 0;

  constructor(aircraft: Aircraft[], air: Air, step_hz: number) {
    this.aircraft = aircraft;
    this.air = air;
    this._step_s = 1 / step_hz;
    this._state = new Float64Array(aircraft.length * STATE_STRIDE);
    this._before = new Float64Array(aircraft.length * STATE_STRIDE);
    this._results = new Float64Array(aircraft.length * RESULT_STRIDE);

    for (let index = 0; index < aircraft.length; index++)
      this._state[index * STATE_STRIDE + STATE.attitude + 3] = 1;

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
   * Fly them all on.
   * @param delta_s How long
   * @param controls What each is told, `CONTROL_STRIDE` numbers each
   * @param output Written: `OUTPUT_STRIDE` numbers each
   */
  advance(delta_s: number, controls: Float64Array, output: Float64Array) {
    const step_s = this._step_s;

    this._left_s += delta_s;

    while (this._left_s >= step_s) {
      this._left_s -= step_s;
      this._before.set(this._state);

      for (let index = 0; index < this.aircraft.length; index++) {
        step_aircraft(
          this.aircraft[index],
          this._state,
          index * STATE_STRIDE,
          controls,
          index * CONTROL_STRIDE,
          this._results,
          index * RESULT_STRIDE,
          this.air,
          step_s,
        );
      }
    }

    this.write(this._left_s / step_s, output);
  }

  /**
   * Write every aircraft out, between its last two steps.
   * @param share How far to the last, 0 to 1
   * @param output Where to
   */
  private write(share: number, output: Float64Array) {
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

        if (k >= STATE.attitude && k < STATE.attitude + 4)
          length += value * value;
      }

      length = Math.sqrt(length) || 1;

      for (let k = STATE.attitude; k < STATE.attitude + 4; k++)
        output[to + k] /= length;

      for (let k = 0; k < RESULT_STRIDE; k++)
        output[to + STATE_STRIDE + k] =
          this._results[index * RESULT_STRIDE + k];
    }
  }
}
