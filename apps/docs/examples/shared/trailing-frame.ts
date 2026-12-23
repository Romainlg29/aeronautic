import { Euler, type Object3D, Quaternion, Vector3 } from "three";

/** How fast it turns after what flies: most of the way in a third of a second. */
const TURN_PER_SECOND = 4;

/** Steeper than this it keeps its heading: straight up there is none. */
const LEAST_LEVEL = 0.2;

/**
 * A level frame that goes where something flies and turns after it, for a
 * camera to sit in: it climbs and turns with the aircraft and does not roll.
 */
export class TrailingFrame {
  protected readonly forward = new Vector3();
  protected readonly angles = new Euler(0, 0, 0, "YXZ");
  protected readonly turned = new Quaternion();
  protected isStarted = false;

  /** Goes straight to where it should be, the next time. */
  restart() {
    this.isStarted = false;
  }

  /**
   * Places the frame. Both are under one +Y up parent, -Z forward.
   * @hot
   */
  follow(deltaSeconds: number, flown: Object3D, frame: Object3D) {
    const { forward, angles, turned } = this;

    forward.set(0, 0, -1).applyQuaternion(flown.quaternion);

    const level = Math.sqrt(forward.x ** 2 + forward.z ** 2);

    if (level > LEAST_LEVEL) angles.y = Math.atan2(-forward.x, -forward.z);

    angles.x = Math.atan2(forward.y, level);
    turned.setFromEuler(angles);
    frame.position.copy(flown.position);
    frame.quaternion.slerp(
      turned,
      this.isStarted ? 1 - Math.exp(-TURN_PER_SECOND * deltaSeconds) : 1,
    );
    this.isStarted = true;
  }
}
