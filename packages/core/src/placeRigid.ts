import { Matrix4, Quaternion, Vector3, type Object3D } from "three";

const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const inverse = new Matrix4();
const unitScale = new Vector3(1, 1, 1);

/**
 * Put a mesh where the aircraft is, rigid and in metres: a scaled model
 * scales where the frame sits, not the size of what is drawn round it.
 * @param mesh The mesh to place
 * @param object What it follows, or nothing for the frame alone
 * @param frame The canonical frame, in the object's own
 * @internal
 * @hot
 */
export const placeRigid = (
  mesh: Object3D,
  object: Object3D | null | undefined,
  frame: Matrix4,
) => {
  if (!object) {
    mesh.matrixWorld.copy(frame);

    return;
  }

  object.matrixWorld.decompose(position, rotation, scale);
  position.setFromMatrixPosition(frame).applyMatrix4(object.matrixWorld);
  mesh.matrixWorld.compose(position, rotation, unitScale);
  mesh.matrixWorld.multiply(inverse.copy(frame).setPosition(0, 0, 0));
};
