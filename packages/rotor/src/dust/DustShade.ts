import type { DustCloud } from "./DustCloud";

const CELLS = 24;

/** The sun at the horizon would cross the cloud for ever */
const LOWEST_SUN = 0.2;

/**
 * How much of the cloud the sunlight has crossed to reach a puff, from how
 * much there is over each patch of the ground, and how high it stands.
 * @internal
 */
export class DustShade {
  protected readonly depth = new Float32Array(CELLS * CELLS);
  protected readonly height = new Float32Array(CELLS * CELLS);
  /** The optical depths `look` last found */
  shade = 0;
  through = 0;

  protected centreX = 0;
  protected centreZ = 0;
  protected cellMeters = 1;

  /**
   * Lay the cloud on its grid.
   * @param cloud The cloud
   * @param extinctionSquareMetersPerKilogram What its grains stop
   * @hot
   */
  measure(cloud: DustCloud, extinctionSquareMetersPerKilogram: number) {
    const { count, positions, massKilograms } = cloud;

    this.depth.fill(0);
    this.height.fill(0);
    this.frame(cloud);

    for (let index = 0; index < count; index++) {
      const cell = this.cellOf(positions[index * 3], positions[index * 3 + 2]);

      this.depth[cell] += massKilograms[index];
      this.height[cell] += massKilograms[index] * positions[index * 3 + 1];
    }

    const perCell =
      extinctionSquareMetersPerKilogram / (this.cellMeters * this.cellMeters);

    for (let cell = 0; cell < this.depth.length; cell++) {
      if (this.depth[cell] <= 0) continue;

      this.height[cell] /= this.depth[cell];
      this.depth[cell] *= perCell;
    }
  }

  /**
   * How deep in the cloud a puff is, seen from the sun, and how deep the
   * cloud is there in all.
   * @param cloud The cloud
   * @param index Which puff
   * @param sunHeight The sine of the sun's height over the horizon
   * @param groundY The ground, from the cloud's origin
   * @returns Itself: read `shade` and `through`
   * @hot
   */
  look(
    cloud: DustCloud,
    index: number,
    sunHeight: number,
    groundY: number,
  ): this {
    const at = index * 3;
    const cell = this.cellOf(cloud.positions[at], cloud.positions[at + 2]);
    const middle = Math.max(this.height[cell] - groundY, 0.5);
    const up = Math.max(cloud.positions[at + 1] - groundY, 0) / middle;

    this.through = this.depth[cell] / Math.max(sunHeight, LOWEST_SUN);

    // Thinning upward, half of it over its middle or so
    this.shade = this.through * Math.exp(-0.7 * up * up);

    return this;
  }

  /** The square the cloud stands on. @hot */
  protected frame(cloud: DustCloud) {
    let left = Infinity;
    let right = -Infinity;
    let near = Infinity;
    let far = -Infinity;

    for (let index = 0; index < cloud.count; index++) {
      const x = cloud.positions[index * 3];
      const z = cloud.positions[index * 3 + 2];

      left = Math.min(left, x);
      right = Math.max(right, x);
      near = Math.min(near, z);
      far = Math.max(far, z);
    }

    if (cloud.count === 0) return;

    this.centreX = (left + right) / 2;
    this.centreZ = (near + far) / 2;
    this.cellMeters = Math.max(right - left, far - near, 8) / CELLS;
  }

  /** @hot */
  protected cellOf(x: number, z: number): number {
    const column = Math.floor((x - this.centreX) / this.cellMeters + CELLS / 2);
    const row = Math.floor((z - this.centreZ) / this.cellMeters + CELLS / 2);

    return (
      Math.min(Math.max(row, 0), CELLS - 1) * CELLS +
      Math.min(Math.max(column, 0), CELLS - 1)
    );
  }
}
