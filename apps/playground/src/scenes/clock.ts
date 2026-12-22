/**
 * The page's clock, stopped, and moved by hand: the effects and TSL's `time`
 * read `performance.now()`, so a scene is the same picture on every run.
 */
export class SceneClock {
  milliseconds = 1000;

  constructor() {
    performance.now = () => this.milliseconds;

    let seed = 1;

    // Park and Miller's generator: what is thrown at random is thrown alike
    Math.random = () => {
      seed = (seed * 48_271) % 2_147_483_647;

      return seed / 2_147_483_647;
    };
  }

  /** Moves on by a step. */
  step(seconds: number) {
    this.milliseconds += seconds * 1000;
  }
}
