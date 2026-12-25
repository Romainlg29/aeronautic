import {
  type InstancedBufferGeometry,
  type Object3D,
  PerspectiveCamera,
  type Vector2,
  Vector3,
} from "three";
import type { Hud } from "../src";

let frame = 0;

/**
 * Draws one frame, from the pilot's eye or so far from it.
 * @returns How many strokes it drew
 */
export const drawFrame = (hud: Hud, from = new Vector3()): number => {
  const camera = new PerspectiveCamera(40, 1, 0.1, 10_000);
  const root: Object3D = hud.group.parent ?? hud.group;

  root.updateMatrixWorld(true);
  camera.position.copy(from).applyMatrix4(hud.group.matrixWorld);
  camera.updateMatrixWorld();
  hud.mesh.onBeforeRender(
    {
      info: { frame: frame++ },
      getDrawingBufferSize: (target: Vector2) => target.set(1000, 1000),
    } as never,
    null as never,
    camera,
    null as never,
    null as never,
    null as never,
  );

  return (hud.mesh.geometry as InstancedBufferGeometry).instanceCount;
};
