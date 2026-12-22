import type { FloatNode, Vector2Node, Vector3Node } from "@aeronautic/core";
import { SpotLight, type Object3D } from "three";
import { Fn, atan, exp, float, vec3 } from "three/tsl";
import type { PlacedBeam } from "./placed";

/**
 * Three's light for a beam: a spot whose pattern is the beam's Gaussian,
 * across and up.
 * @param target What it points at
 * @param tangent The tangent of the spot's half-angle
 * @param inverse One over the Gaussian's half-widths, radians
 * @returns The light, not yet hung
 * @internal
 */
export const createSpotLight = (
  target: Object3D,
  tangent: PlacedBeam["tangent"],
  inverse: PlacedBeam["inverse"],
): SpotLight => {
  const light = new SpotLight(0xffffff, 0, 0, Math.PI / 4, 0, 2);
  const camera = light.shadow.camera;

  light.target = target;

  // Only the frame its pattern is laid in: wide open from the lens to past
  // any scene
  camera.near = 0.05;
  camera.far = 1e5;
  camera.updateProjectionMatrix();

  const tangentNode = tangent as unknown as FloatNode;
  const spread = inverse as unknown as Vector2Node;

  // Three calls it with where the point is in that frame, 0 to 1 across and
  // up, and asks it for a cache key: a TSL function
  const pattern = Fn(([coord]: [Vector3Node]) => {
    const across = atan(coord.x.mul(2).sub(1).mul(tangentNode)).mul(spread.x);
    const up = atan(coord.y.mul(2).sub(1).mul(tangentNode)).mul(spread.y);

    return vec3(
      exp(
        across
          .mul(across)
          .add(up.mul(up))
          .mul(float(-Math.log(10))),
      ),
    );
  });

  (light as SpotLight & { colorNode: unknown }).colorNode = pattern;

  return light;
};
