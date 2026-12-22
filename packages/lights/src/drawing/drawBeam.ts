import { writeSceneFog } from "@aeronautic/core";
import type { Object3D } from "three";
import type { Lights } from "../Lights";
import { tick } from "../lightsFrame";
import type { PlacedBeam, Renderer } from "../placed";
import { placeAxes, placeBeam, mountPosition } from "../placement";
import { scratchU, scratchV, scratchVector } from "../scratch";

/**
 * Lay a beam's hull, just before it is drawn.
 * @param lights Whose it is
 * @param beam The beam
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @hot
 * @internal
 */
export const drawBeam = (
  lights: Lights,
  beam: PlacedBeam,
  renderer: Renderer,
  scene: Object3D,
) => {
  tick(lights, renderer);
  placeAxes(lights);
  placeBeam(lights, beam);

  const uniforms = beam.uniforms;
  const origin = mountPosition(lights, beam.at, uniforms.origin.value);
  const length = uniforms.length.value;

  uniforms.along.value.copy(beam.along);
  uniforms.across.value.copy(beam.across);
  uniforms.up.value.copy(beam.up);

  beam.mesh.matrixWorld
    .makeBasis(
      scratchU
        .copy(beam.across)
        .multiplyScalar(uniforms.tangents.value.x * length),
      scratchV.copy(beam.up).multiplyScalar(uniforms.tangents.value.y * length),
      scratchVector.copy(beam.along).multiplyScalar(length),
    )
    .setPosition(origin);

  writeSceneFog(uniforms.fog, scene);
};
