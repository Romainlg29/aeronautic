import {
  createGlareGeometry,
  createGlareMaterial,
  EFFECT_RENDER_ORDER,
  type SceneBackdrop,
} from "@aeronautic/core";
import { Mesh, type PerspectiveCamera } from "three";
import type { GunMesh, LineMesh } from "../gunMeshes";
import { createLineMaterial } from "../lineMaterial";
import { createLineGeometry } from "../lines";
import type { Renderer } from "../step";
import type { BulletImpacts } from "./BulletImpacts";
import type { BulletImpactsQuality } from "./bulletImpactsOptions";
import { drawDust } from "./drawDust";
import { drawSparks } from "./drawSparks";

/**
 * The three geometries, with room for the most there may be.
 * @param quality How much is drawn
 * @returns The geometries
 * @internal
 */
export const createImpactGeometries = ({
  sparks,
  jets,
}: BulletImpactsQuality) => ({
  light: createLineGeometry(2 * sparks),
  glare: createGlareGeometry(sparks),
  dust: createLineGeometry(jets, true),
});

/**
 * The three things drawn: the lights, their glare, and the dust and water.
 * @param impacts Whose they are
 * @param backdrop The opaque scene, when drawn in a pass of their own
 * @returns The meshes
 * @internal
 */
export const createImpactMeshes = (
  impacts: BulletImpacts,
  backdrop?: SceneBackdrop,
) => {
  const geometries = createImpactGeometries(impacts.quality);
  const dust: LineMesh = new Mesh(
    geometries.dust,
    createLineMaterial("dust", backdrop),
  );
  const light: LineMesh = new Mesh(
    geometries.light,
    createLineMaterial("light", backdrop),
  );
  const glare: GunMesh = new Mesh(
    geometries.glare,
    createGlareMaterial(impacts._glareUniforms, backdrop),
  );

  dust.name = "BulletImpactsDust";
  light.name = "BulletImpactsLight";
  glare.name = "BulletImpactsGlare";
  glare.renderOrder = EFFECT_RENDER_ORDER + 1;

  // The lines are in the camera's view space, so they go where it is
  for (const [mesh, draw] of [
    [dust, drawDust],
    [light, drawSparks],
  ] as const) {
    mesh.renderOrder = EFFECT_RENDER_ORDER;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      mesh.matrixWorld.copy(camera.matrixWorld);
      draw(
        impacts,
        renderer as unknown as Renderer,
        scene,
        camera as PerspectiveCamera,
      );
    };
  }

  for (const mesh of [dust, light, glare]) mesh.frustumCulled = false;

  return { light, glare, dust };
};
