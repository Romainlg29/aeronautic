import {
  createGlareGeometry,
  createGlareMaterial,
  type GlareUniforms,
  type SceneBackdrop,
} from "@aeronautic/core";
import {
  DoubleSide,
  Mesh,
  type BufferGeometry,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import type { Countermeasures } from "./Countermeasures";
import { createChaffGeometry, createChaffMaterial } from "./chaff";
import type { Renderer } from "./countermeasuresState";
import { drawChaff } from "./drawing/drawChaff";
import { drawGlare } from "./drawing/drawGlare";
import { drawSmoke } from "./drawing/drawSmoke";
import { drawTrail } from "./drawing/drawTrail";
import { createSmokeGeometry, createSmokeMaterial } from "./smoke";
import { createTrailGeometry, createTrailMaterial } from "./trail";
import type { CountermeasuresQuality } from "./types";

/**
 * One of the four things drawn.
 * @internal
 */
export type CountermeasuresMesh = Mesh<BufferGeometry, MeshBasicNodeMaterial>;

type Drawn = {
  name: string;
  renderOrder: number;
  geometry: BufferGeometry;
  material: MeshBasicNodeMaterial;
  draw: (
    countermeasures: Countermeasures,
    renderer: Renderer,
    scene: Object3D,
    camera: PerspectiveCamera,
  ) => void;
};

const createMesh = (countermeasures: Countermeasures, drawn: Drawn) => {
  const mesh = new Mesh(drawn.geometry, drawn.material);

  mesh.name = drawn.name;
  mesh.userData.countermeasures = countermeasures;
  mesh.frustumCulled = false;
  mesh.renderOrder = drawn.renderOrder;
  mesh.material.side = DoubleSide;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    // Drawn from another scene, a volume pass's, its corners are still laid
    // in the group's frame
    if (mesh.parent !== countermeasures.group) {
      mesh.matrixWorld.copy(countermeasures.group.matrixWorld);
    }

    drawn.draw(
      countermeasures,
      renderer as unknown as Renderer,
      scene,
      camera as PerspectiveCamera,
    );
  };

  return mesh;
};

/**
 * The geometry of each thing drawn, with room for the most there may be.
 * @param quality How many are drawn
 * @returns The four geometries
 * @internal
 */
export const createGeometries = ({
  flares,
  chaff,
}: CountermeasuresQuality) => ({
  glare: createGlareGeometry(flares),
  trail: createTrailGeometry(flares),
  smoke: createSmokeGeometry(flares),
  clouds: createChaffGeometry(chaff),
});

/**
 * The four things drawn: the glare, the trails, the smoke and the chaff.
 * @param countermeasures Whose they are
 * @param uniforms The glare's
 * @param backdrop The opaque scene, when drawn in a pass of their own
 * @returns The meshes
 * @internal
 */
export const createMeshes = (
  countermeasures: Countermeasures,
  uniforms: GlareUniforms,
  backdrop?: SceneBackdrop,
) => {
  const geometries = createGeometries(countermeasures.quality);

  return {
    glare: createMesh(countermeasures, {
      name: "CountermeasuresGlare",
      renderOrder: 2,
      geometry: geometries.glare,
      material: createGlareMaterial(uniforms, backdrop),
      draw: drawGlare,
    }),
    trail: createMesh(countermeasures, {
      name: "CountermeasuresTrail",
      renderOrder: 1,
      geometry: geometries.trail,
      material: createTrailMaterial(backdrop),
      draw: drawTrail,
    }),
    smoke: createMesh(countermeasures, {
      name: "CountermeasuresSmoke",
      renderOrder: 0,
      geometry: geometries.smoke,
      material: createSmokeMaterial(backdrop),
      draw: drawSmoke,
    }),
    clouds: createMesh(countermeasures, {
      name: "CountermeasuresChaff",
      renderOrder: 0,
      geometry: geometries.clouds,
      material: createChaffMaterial(backdrop),
      draw: drawChaff,
    }),
  };
};
