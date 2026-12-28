import {
  createGlareGeometry,
  createGlareMaterial,
  EFFECT_RENDER_ORDER,
  testHeadsetDepth,
  type SceneBackdrop,
} from "@aeronautic/core";
import {
  Mesh,
  type BufferGeometry,
  type InstancedBufferGeometry,
  type PerspectiveCamera,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import type { Gunfire } from "./Gunfire";
import { drawLight } from "./drawing/drawLight";
import { drawSmoke } from "./drawing/drawSmoke";
import type { GunfireQuality } from "./gunfireOptions";
import { createLineMaterial } from "./lineMaterial";
import { createLineGeometry } from "./lines";
import type { Renderer } from "./step";

/** @internal */
export type GunMesh = Mesh<BufferGeometry, MeshBasicNodeMaterial>;

/** @internal */
export type LineMesh = Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;

/**
 * The three geometries, with room for the most there may be.
 * @param quality How much is drawn
 * @param muzzles How many muzzles: two lines and a glare each
 * @returns The geometries
 * @internal
 */
export const createGunGeometries = (
  { tracers, smoke }: GunfireQuality,
  muzzles: number,
) => ({
  light: createLineGeometry(tracers + 2 * muzzles),
  glare: createGlareGeometry(tracers + muzzles),
  smoke: createLineGeometry(smoke),
});

/**
 * The three things drawn: the lights, their glare and the smoke.
 * @param gunfire Whose they are
 * @param backdrop The opaque scene, when drawn in a pass of their own
 * @returns The meshes
 * @internal
 */
export const createGunMeshes = (gunfire: Gunfire, backdrop?: SceneBackdrop) => {
  const geometries = createGunGeometries(
    gunfire.quality,
    gunfire.muzzles.length,
  );
  // The smoke first: sorted from the same place, it is drawn before the light
  const smoke: LineMesh = new Mesh(
    geometries.smoke,
    createLineMaterial("smoke", backdrop),
  );
  const light: LineMesh = new Mesh(
    geometries.light,
    createLineMaterial("light", backdrop),
  );
  const glare: GunMesh = new Mesh(
    geometries.glare,
    createGlareMaterial(gunfire._glareUniforms, backdrop),
  );

  light.name = "GunfireLight";
  smoke.name = "GunfireSmoke";
  glare.name = "GunfireGlare";
  smoke.renderOrder = EFFECT_RENDER_ORDER;
  light.renderOrder = EFFECT_RENDER_ORDER;
  glare.renderOrder = EFFECT_RENDER_ORDER + 1;

  // The lines are in the camera's view space, so they go where it is
  light.onBeforeRender = (renderer, scene, camera) => {
    light.matrixWorld.copy(camera.matrixWorld);
    drawLight(
      gunfire,
      renderer as unknown as Renderer,
      scene,
      camera as PerspectiveCamera,
    );
  };
  smoke.onBeforeRender = (renderer, scene, camera) => {
    smoke.matrixWorld.copy(camera.matrixWorld);
    drawSmoke(
      gunfire,
      renderer as unknown as Renderer,
      scene,
      camera as PerspectiveCamera,
    );
  };

  glare.onBeforeRender = (_renderer, _scene, camera) =>
    testHeadsetDepth(glare.material, camera, backdrop);

  // The light's lines lay the glare too, and are drawn before it
  for (const mesh of [light, smoke, glare]) {
    mesh.frustumCulled = false;
    mesh.userData.gunfire = gunfire;
  }

  return { light, smoke, glare };
};
