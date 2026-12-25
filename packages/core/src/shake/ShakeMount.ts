/** How many jolts can last at once: one more is given whole, there and then. */
const MOST_JOLTS = 8;

/** What each jolt keeps: its acceleration, and how long it has left. */
const JOLT_FIELDS = 4;
const LEFT = 3;

/** An airframe's change of velocity: to the right, up and back, in m/s. */
export type JoltVelocity = readonly [right: number, up: number, back: number];

/**
 * What holds a camera in an airframe: a damped spring along each axis, which
 * the airframe's accelerations leave behind.
 * @internal
 */
export class ShakeMount {
  /** Where the camera is off its place, in metres: right, up, back. */
  readonly offset = new Float64Array(3);

  /** The same, a step ago. */
  readonly previous = new Float64Array(3);

  protected readonly _velocity = new Float64Array(3);
  protected readonly _jolts = new Float64Array(MOST_JOLTS * JOLT_FIELDS);

  /**
   * Give the airframe a change of velocity.
   * @param velocity The change, in m/s
   * @param durationSeconds How long it takes
   * @hot
   */
  jolt(velocity: JoltVelocity, durationSeconds: number) {
    const slot = durationSeconds > 0 ? this.freeSlot() : -1;

    for (let axis = 0; axis < 3; axis++) {
      if (slot < 0) this._velocity[axis] -= velocity[axis];
      else this._jolts[slot + axis] = velocity[axis] / durationSeconds;
    }

    if (slot >= 0) this._jolts[slot + LEFT] = durationSeconds;
  }

  /**
   * One step of an axis, under the airframe's acceleration along it.
   * Before `endJolts`, which counts the step on the jolts.
   * @param axis 0 to the right, 1 up, 2 back
   * @param acceleration The airframe's, in m/s², the jolts' aside
   * @param stepSeconds How far on
   * @param spring The mount's natural frequency, in rad/s, and its damping
   * @hot
   */
  step(
    axis: number,
    acceleration: number,
    stepSeconds: number,
    spring: Readonly<{ radiansPerSecond: number; dampingRatio: number }>,
  ) {
    const { radiansPerSecond, dampingRatio } = spring;
    const offset = this.offset[axis];
    const pull =
      this._velocity[axis] -
      stepSeconds * (acceleration + radiansPerSecond ** 2 * offset) -
      this.joltAlong(axis, stepSeconds);

    // The damping taken at the step's end, so no amount of it overshoots
    const velocity =
      pull / (1 + 2 * dampingRatio * radiansPerSecond * stepSeconds);

    this.previous[axis] = offset;
    this._velocity[axis] = velocity;
    this.offset[axis] = offset + velocity * stepSeconds;
  }

  /**
   * Count a step on every jolt.
   * @hot
   */
  endJolts(stepSeconds: number) {
    for (let slot = LEFT; slot < this._jolts.length; slot += JOLT_FIELDS) {
      this._jolts[slot] = Math.max(this._jolts[slot] - stepSeconds, 0);
    }
  }

  /** Still, and in its place. */
  reset() {
    this.offset.fill(0);
    this.previous.fill(0);
    this._velocity.fill(0);
    this._jolts.fill(0);
  }

  /**
   * The velocity the jolts give an axis over a step, their last cut short.
   * @hot
   */
  protected joltAlong(axis: number, stepSeconds: number): number {
    let velocity = 0;

    for (let slot = 0; slot < this._jolts.length; slot += JOLT_FIELDS) {
      velocity +=
        this._jolts[slot + axis] *
        Math.min(this._jolts[slot + LEFT], stepSeconds);
    }

    return velocity;
  }

  /** @hot */
  protected freeSlot(): number {
    for (let slot = 0; slot < this._jolts.length; slot += JOLT_FIELDS) {
      if (this._jolts[slot + LEFT] <= 0) return slot;
    }

    return -1;
  }
}
