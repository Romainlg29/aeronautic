import { STANDARD_GRAVITY } from "@aeronautic/core";
import { Matrix4, type Object3D, Vector3 } from "three";

const UP = new Vector3(0, 0, 1);

/**
 * A level turn to the left, round the middle of an east-north-up frame: where
 * the aircraft is, how it is banked for the turn, and which way it is headed.
 */
export class LevelTurn {
  readonly radiusMeters: number;
  readonly airspeedMetersPerSecond: number;

  protected angleRadians: number;
  protected readonly radial = new Vector3();
  protected readonly forward = new Vector3();
  protected readonly right = new Vector3();
  protected readonly lift = new Vector3();
  protected readonly back = new Vector3();
  protected readonly axes = new Matrix4();

  constructor(
    radiusMeters: number,
    airspeedMetersPerSecond: number,
    startRadians: number,
  ) {
    this.radiusMeters = radiusMeters;
    this.airspeedMetersPerSecond = airspeedMetersPerSecond;
    this.angleRadians = startRadians;
  }

  /** What the turn pulls to the side, in g. */
  protected get sidewaysLoad() {
    return (
      this.airspeedMetersPerSecond ** 2 / (this.radiusMeters * STANDARD_GRAVITY)
    );
  }

  /** Lift over weight: what holds it up, and what turns it. */
  get loadFactor() {
    return Math.hypot(1, this.sidewaysLoad);
  }

  /**
   * Flies on, and places what follows: the level frame, headed as it flies,
   * and the aircraft in it, banked. Both have -Z forward and +Y up.
   * @hot
   */
  fly(
    seconds: number,
    altitudeMeters: number,
    level: Object3D,
    banked: Object3D,
  ) {
    const { radiusMeters, radial, forward, right, back, lift, axes } = this;

    this.angleRadians +=
      (this.airspeedMetersPerSecond * seconds) / radiusMeters;
    radial.set(Math.cos(this.angleRadians), Math.sin(this.angleRadians), 0);
    forward.crossVectors(UP, radial);
    back.copy(forward).negate();
    right.crossVectors(forward, UP);

    level.position
      .copy(radial)
      .multiplyScalar(radiusMeters)
      .setZ(altitudeMeters);
    level.quaternion.setFromRotationMatrix(axes.makeBasis(right, UP, back));

    // Its lift leans in by the bank: up holds its weight, across turns it
    lift.copy(radial).multiplyScalar(-this.sidewaysLoad).add(UP).normalize();
    banked.rotation.z = Math.atan2(-lift.dot(right), lift.z);
  }
}
