import { type Object3D, Plane, Vector3 } from "three";

const EARTH_RADIUS_METERS = 6_371_000;

/**
 * The sea under something that flies, as a plane. The example's frame is flat
 * and the sea is round: 11 km out it is 9 m lower, more than a low pass is high.
 */
export class SeaUnder {
  /** In the world, for the spray */
  readonly plane = new Plane(new Vector3(0, 1, 0), 0);

  protected readonly normal = new Vector3();
  protected readonly point = new Vector3();

  /**
   * How high over the sea something is.
   * @param position Metres from the center: east, up and south
   * @hot
   */
  heightOf({ x, y, z }: Vector3): number {
    return y + (x * x + z * z) / (2 * EARTH_RADIUS_METERS);
  }

  /**
   * Puts the plane under it.
   * @param position Metres from the center: east, up and south
   * @param frame What that is measured in
   * @hot
   */
  follow(position: Vector3, frame: Object3D) {
    const { normal, point, plane } = this;

    point.copy(position);
    point.y -= this.heightOf(position);
    normal
      .set(
        position.x / EARTH_RADIUS_METERS,
        1,
        position.z / EARTH_RADIUS_METERS,
      )
      .transformDirection(frame.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(
      normal,
      point.applyMatrix4(frame.matrixWorld),
    );
  }
}
