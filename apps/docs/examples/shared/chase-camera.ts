import { useInstance } from "@aeronautic/core/react";
import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect } from "react";
import {
  Matrix4,
  type Object3D,
  PerspectiveCamera,
  Vector3,
  type Vector3Tuple,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const ONE = new Vector3(1, 1, 1);

/** The canvas's camera, held in the frame of something that flies. */
class ChaseCamera {
  /** Where the mouse turns it to, in that frame. */
  readonly held = new PerspectiveCamera();
  readonly orbit = new OrbitControls(this.held);

  protected readonly placed = new Matrix4();
  protected readonly scale = new Vector3();

  constructor() {
    this.orbit.enableDamping = true;
    this.orbit.enablePan = false;
  }

  /**
   * Puts the camera round the frame, which has been placed for this frame.
   * @hot
   */
  follow(camera: PerspectiveCamera, frame: Object3D) {
    this.orbit.update();
    this.held.updateMatrix();
    frame.updateWorldMatrix(true, true);
    this.placed.multiplyMatrices(frame.matrixWorld, this.held.matrix);
    this.placed.decompose(camera.position, camera.quaternion, this.scale);
    camera.scale.copy(ONE);
    camera.updateMatrixWorld();
  }

  dispose() {
    this.orbit.dispose();
  }
}

/** A camera to turn round what flies, from where it starts. */
export const useChaseCamera = ({
  position: [x, y, z],
  target: [targetX, targetY, targetZ],
  distances: [nearest, farthest],
}: {
  position: Vector3Tuple;
  target: Vector3Tuple;
  distances: readonly [nearest: number, farthest: number];
}) => {
  const { renderer, events } = useThree();
  const chase = useInstance(() => new ChaseCamera(), []);
  const element = (events.connected ?? renderer.domElement) as HTMLElement;

  useLayoutEffect(() => {
    chase.held.position.set(x, y, z);
    chase.orbit.target.set(targetX, targetY, targetZ);
    chase.orbit.minDistance = nearest;
    chase.orbit.maxDistance = farthest;
  }, [chase, x, y, z, targetX, targetY, targetZ, nearest, farthest]);

  useEffect(() => {
    chase.orbit.connect(element);

    return () => chase.orbit.disconnect();
  }, [chase, element]);

  return chase;
};
