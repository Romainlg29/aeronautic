import {
  createGlareGeometry,
  createGlareMaterial,
  createPuffGeometry,
  createPuffMaterial,
  createPuffTexture,
  EFFECT_RENDER_ORDER,
  testHeadsetDepth,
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
import { createTrailGeometry, createTrailMaterial } from "./trail";
import type { CountermeasuresQuality } from "./types";

/**
 * One of the four things drawn.
 * @internal
 */
export type CountermeasuresMesh = Mesh<BufferGeometry, MeshBasicNodeMaterial>;

type Drawn = {
  name: string;
  /** Whether it is on the eye, over everything, rather than in the scene */
  isGlare?: boolean;

  /** Whether its material reads the depth, rather than being tested by it */
  readsDepth?: boolean;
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
  mesh.renderOrder = drawn.isGlare === true ? 2 : EFFECT_RENDER_ORDER;
  mesh.material.side = DoubleSide;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    // Drawn from another scene, a volume pass's, its corners are still laid
    // in the group's frame
    if (mesh.parent !== countermeasures.group) {
      mesh.matrixWorld.copy(countermeasures.group.matrixWorld);
    }

    if (drawn.readsDepth === true) {
      testHeadsetDepth(mesh.material, camera, countermeasures._backdrop);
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
  puffs,
  chaff,
}: CountermeasuresQuality) => ({
  glare: createGlareGeometry(flares),
  trail: createTrailGeometry(flares),
  smoke: createPuffGeometry(flares * puffs, 1),
  clouds: createChaffGeometry(chaff),
});

/**
 * The texture the smoke's puffs ride in, with the flares' light on each.
 * @param quality How many are drawn
 * @returns The texture
 * @internal
 */
export const createSmokePuffs = ({ flares, puffs }: CountermeasuresQuality) =>
  createPuffTexture(flares * puffs, 2);

/**
 * The smoke's material, compiled for its texture: another needs another.
 * @param countermeasures Whose it is
 * @returns The material
 * @internal
 */
export const createSmokeMaterial = (
  countermeasures: Countermeasures,
): MeshBasicNodeMaterial => {
  const material = createPuffMaterial({
    uniforms: countermeasures._smokeUniforms,
    puffs: countermeasures._puffs,
    backdrop: countermeasures._backdrop,
    isLitNearby: true,
  });

  material.name = "CountermeasuresSmokeMaterial";

  return material;
};

/**
 * The four things drawn: the glare, the trails, the smoke and the chaff.
 * @param countermeasures Whose they are
 * @returns The meshes
 * @internal
 */
export const createMeshes = (countermeasures: Countermeasures) => {
  const { _backdrop: backdrop, _glareUniforms: uniforms } = countermeasures;
  const geometries = createGeometries(countermeasures.quality);

  // Sorted from one place, so drawn in the order they are made: the light over
  // the smoke it is in
  return {
    smoke: createMesh(countermeasures, {
      name: "CountermeasuresSmoke",
      geometry: geometries.smoke,
      material: createSmokeMaterial(countermeasures),
      readsDepth: true,
      draw: drawSmoke,
    }),
    clouds: createMesh(countermeasures, {
      name: "CountermeasuresChaff",
      geometry: geometries.clouds,
      material: createChaffMaterial(backdrop),
      draw: drawChaff,
    }),
    trail: createMesh(countermeasures, {
      name: "CountermeasuresTrail",
      geometry: geometries.trail,
      material: createTrailMaterial(countermeasures._trailUniforms, backdrop),
      draw: drawTrail,
    }),
    glare: createMesh(countermeasures, {
      name: "CountermeasuresGlare",
      isGlare: true,
      readsDepth: true,
      geometry: geometries.glare,
      material: createGlareMaterial(uniforms, backdrop),
      draw: drawGlare,
    }),
  };
};
