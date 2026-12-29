import { degreesToRadians } from "@aeronautic/core";
import type { Earth } from "@earthkit/globe";
import type { Vector3 } from "three";

const METERS_PER_DEGREE = 111_320;

/** Closer to the ground than this it is as good as in it. */
const LEAST_CLEARANCE_METERS = 12;

/** Over the sea there is nothing to hit but the waves. */
const LEAST_OVER_SEA_METERS = 2;

/** Ground lower than this is the sea: the terrain is flat there. */
const SEA_METERS = 0.3;

/** Further out the Earth has curved 100 m away from the example's flat frame. */
const FURTHEST_METERS = 35_000;

/** A height is a ray through the ground's tiles: not one a frame. */
const SECONDS_BETWEEN_LOOKS = 0.1;

/**
 * Watches for an aircraft that has flown into the ground, or too far away. It
 * knows the terrain's height and not the buildings'.
 */
export class GroundWatch {
  protected readonly earth: Earth;
  protected readonly center: {
    longitudeDegrees: number;
    latitudeDegrees: number;
  };
  protected readonly metersPerLongitude: number;
  protected readonly under: [longitude: number, latitude: number] = [0, 0];
  protected secondsSince = 0;

  /** Whether what was last under it was the sea */
  isOverSea = false;

  constructor(
    earth: Earth,
    center: { longitudeDegrees: number; latitudeDegrees: number },
  ) {
    this.earth = earth;
    this.center = center;
    this.metersPerLongitude =
      METERS_PER_DEGREE * Math.cos(degreesToRadians(center.latitudeDegrees));
  }

  /**
   * @param deltaSeconds The frame's
   * @param position Metres from the center: east, up and south
   * @param heightMeters How high over the sea that is
   * @returns Whether it has to be put back
   * @hot
   */
  isLost(deltaSeconds: number, { x, z }: Vector3, heightMeters: number) {
    this.secondsSince += deltaSeconds;

    if (this.secondsSince < SECONDS_BETWEEN_LOOKS) return false;

    this.secondsSince = 0;

    if (x * x + z * z > FURTHEST_METERS ** 2) return true;

    const { under, center } = this;

    under[0] = center.longitudeDegrees + x / this.metersPerLongitude;
    under[1] = center.latitudeDegrees - z / METERS_PER_DEGREE;

    const ground = this.earth.queryTerrainElevation(under) ?? 0;

    this.isOverSea = ground < SEA_METERS;

    return (
      heightMeters - ground <
      (this.isOverSea ? LEAST_OVER_SEA_METERS : LEAST_CLEARANCE_METERS)
    );
  }
}
