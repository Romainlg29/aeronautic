// The noise a shake is made of, the same however long the frames are
// See docs/design/core.md, "The camera's shake"

/**
 * Random numbers from a seed, along the normal distribution.
 * @internal
 */
export class NormalRandom {
  protected _state: number;
  protected _spare = 0;
  protected _hasSpare = false;

  constructor(seed: number) {
    this._state = seed | 0;
  }

  /**
   * The next one: mean 0, variance 1.
   * @hot
   */
  next(): number {
    if (this._hasSpare) {
      this._hasSpare = false;

      return this._spare;
    }

    // From 1 - u, never 0, whose logarithm is infinite
    const radius = Math.sqrt(-2 * Math.log(1 - this.uniform()));
    const angle = 2 * Math.PI * this.uniform();

    this._spare = radius * Math.sin(angle);
    this._hasSpare = true;

    return radius * Math.cos(angle);
  }

  /**
   * Mulberry32: evenly from 0 to 1.
   * @hot
   */
  protected uniform(): number {
    this._state = (this._state + 0x6d_2b_79_f5) | 0;

    let mixed = Math.imul(this._state ^ (this._state >>> 15), 1 | this._state);

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  }
}

/**
 * Gusts: noise that wanders, and forgets where it was. Variance 1.
 * @internal
 */
export class GustNoise {
  value = 0;

  /**
   * @param random Where its randomness comes from
   * @param stepSeconds How far on
   * @param lastingSeconds How long it remembers
   * @hot
   */
  step(random: NormalRandom, stepSeconds: number, lastingSeconds: number) {
    const kept = Math.exp(-stepSeconds / lastingSeconds);

    this.value = this.value * kept + Math.sqrt(1 - kept * kept) * random.next();
  }
}

/**
 * Buffet: a mode of the airframe rung at random. Variance 1.
 * @internal
 */
export class ModeNoise {
  value = 0;
  protected _quadrature = 0;

  /**
   * @param random Where its randomness comes from
   * @param stepSeconds How far on
   * @param hertz What it rings at
   * @param dampingRatio How soon it forgets
   * @hot
   */
  step(
    random: NormalRandom,
    stepSeconds: number,
    hertz: number,
    dampingRatio: number,
  ) {
    const angle = 2 * Math.PI * hertz * stepSeconds;
    const kept = Math.exp(-dampingRatio * angle);
    const added = Math.sqrt(1 - kept * kept);
    const cosine = kept * Math.cos(angle);
    const sine = kept * Math.sin(angle);
    const { value, _quadrature: quadrature } = this;

    this.value = value * cosine - quadrature * sine + added * random.next();
    this._quadrature =
      value * sine + quadrature * cosine + added * random.next();
  }
}
