import { createGlareGeometry } from "@aeronautic/core";
import { Mesh, Object3D, PointLight, Vector2, Vector3 } from "three";
import { uniform } from "three/tsl";
import type { Lights } from "./Lights";
import { LAMP, type Lamp } from "./beam";
import { createBeamMaterial } from "./beamMaterial";
import { createBeamUniforms } from "./beamUniforms";
import { writeAir, writeColors } from "./conditions";
import { drawBeam } from "./drawing/drawBeam";
import type { PlacedBeam, PlacedFlash, Renderer } from "./placed";
import { hang, isPosition } from "./placement";
import { scratchVector } from "./scratch";
import { createSpotLight } from "./spotLight";
import type { AntiCollisionLight, BeamLight, LightMount } from "./types";

const resolveLamp = (lamp?: BeamLight["lamp"]): Lamp =>
  typeof lamp === "string" ? LAMP[lamp] : (lamp ?? LAMP.landing);

const createPointLight = (lights: Lights, at: LightMount): PointLight => {
  const point = new PointLight(0xffffff, 0);

  hang(lights, point, at);

  return point;
};

const placeFlash = (
  lights: Lights,
  light: AntiCollisionLight,
): PlacedFlash => ({
  at: light.at,
  red: (light.color ?? "red") === "red",
  phaseSeconds: light.phaseSeconds ?? 0,
  level: 0,
  color: [1, 1, 1],
  point: lights._illuminate.anticollision
    ? createPointLight(lights, light.at)
    : null,
});

/** What a beam points at: along a node's -Z, or forward, unless told */
const createTarget = (lights: Lights, light: BeamLight): Object3D => {
  const target = new Object3D();
  const { at, direction } = light;

  if (isPosition(at)) {
    target.position
      .set(...at)
      .add(
        direction
          ? scratchVector.set(...direction).normalize()
          : lights._forward,
      );
    lights.group.add(target);
  } else {
    target.position.set(...(direction ?? ([0, 0, -1] as const)));
    at.add(target);
  }

  return target;
};

const createBeamMesh = (
  lights: Lights,
  uniforms: PlacedBeam["uniforms"],
): PlacedBeam["mesh"] => {
  const mesh = new Mesh(
    lights._beamGeometry,
    createBeamMaterial({
      uniforms,
      steps: lights._quality.steps,
      backdrop: lights._backdrop,
    }),
  );

  mesh.name = "LightsBeam";
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldAutoUpdate = false;
  mesh.renderOrder = 1;
  lights.volumes.add(mesh);

  return mesh;
};

const createBeam = (lights: Lights, light: BeamLight): PlacedBeam => {
  const uniforms = createBeamUniforms();
  const target = createTarget(lights, light);
  const tangent = uniform(1) as unknown as PlacedBeam["tangent"];
  const inverse = uniform(
    new Vector2(1, 1),
  ) as unknown as PlacedBeam["inverse"];
  const point = lights._illuminate.beams
    ? createSpotLight(target, tangent, inverse)
    : null;

  if (point) hang(lights, point, light.at);

  const beam: PlacedBeam = {
    at: light.at,
    lamp: resolveLamp(light.lamp),
    switch: light.switch ?? (light.lamp === "taxi" ? "taxi" : "landing"),
    onGear: light.onGear ?? false,
    direction: light.direction ?? null,
    target,
    mesh: createBeamMesh(lights, uniforms),
    uniforms,
    tangent,
    inverse,
    on: false,
    color: [1, 1, 1],
    point,
    along: new Vector3(0, 0, -1),
    across: new Vector3(1, 0, 0),
    up: new Vector3(0, 1, 0),
  };

  beam.mesh.onBeforeRender = (renderer, scene) =>
    drawBeam(lights, beam, renderer as unknown as Renderer, scene);

  return beam;
};

/**
 * Take every light down.
 * @param lights Whose they are
 * @internal
 */
export const clearLights = (lights: Lights) => {
  for (const { point } of lights._allLights) {
    point?.removeFromParent();
    point?.dispose();
  }

  for (const beam of lights._beamLights) {
    beam.target.removeFromParent();
    beam.mesh.removeFromParent();
    beam.mesh.material.dispose();
  }

  lights._navigationLights = [];
  lights._flashLights = [];
  lights._beamLights = [];
  lights._allLights = [];
};

/**
 * Make every light again, for the airframe, the quality and what lights the
 * scene.
 * @param lights Whose they are
 * @internal
 */
export const rebuild = (lights: Lights) => {
  clearLights(lights);

  const { navigation, anticollision, beams } = lights._airframe;

  lights._navigationLights = navigation.map((light) => ({
    ...light,
    color: [1, 1, 1],
    point: lights._illuminate.navigation
      ? createPointLight(lights, light.at)
      : null,
  }));
  lights._flashLights = anticollision.map((light) => placeFlash(lights, light));
  lights._beamLights = beams.map((light) => createBeam(lights, light));
  lights._allLights = [
    ...lights._navigationLights,
    ...lights._flashLights,
    ...lights._beamLights,
  ];

  lights.glare.geometry.dispose();
  lights.glare.geometry = createGlareGeometry(lights._allLights.length);

  writeColors(lights);
  writeAir(lights);
};
