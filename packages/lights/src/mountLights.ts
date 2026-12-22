import { createGlareGeometry } from "@aeronautic/core";
import { Mesh, Object3D, PointLight, Vector2, Vector3 } from "three";
import { uniform } from "three/tsl";
import type { Lights } from "./Lights";
import { LAMP, type Lamp } from "./beam";
import { createBeamMaterial } from "./beamMaterial";
import { createBeamUniforms } from "./beamUniforms";
import {
  chromaticityRgb,
  ILLUMINANT_A_KELVIN,
  LED_GREEN,
  LED_RED,
  planckian,
} from "./color";
import { writeAir } from "./conditions";
import { drawBeam } from "./drawing/drawBeam";
import { ANTICOLLISION_CANDELAS, type Pulse } from "./flash";
import type {
  Placed,
  PlacedBeam,
  PlacedFlash,
  PlacedNavigation,
  Renderer,
} from "./placed";
import { hang, isPosition } from "./placement";
import { scratchVector } from "./scratch";
import { createSpotLight } from "./spotLight";
import type {
  AntiCollisionLightOptions,
  LandingLightOptions,
  LightMount,
  MountedLight,
  NavigationLightOptions,
} from "./types";

const resolveLamp = (lamp?: LandingLightOptions["lamp"]): Lamp =>
  typeof lamp === "string" ? LAMP[lamp] : (lamp ?? LAMP.landing);

/** Xenon's arc, kelvin */
const XENON_KELVIN = 6000;

const XENON_FLASH: Pulse = { shape: "exponential", durationSeconds: 2e-4 };

const SIDE_COLOR = {
  left: LED_RED,
  right: LED_GREEN,
  aft: planckian(ILLUMINANT_A_KELVIN),
};

const createPointLight = (lights: Lights, at: LightMount): PointLight => {
  const point = new PointLight(0xffffff, 0);

  hang(lights, point, at);

  return point;
};

/**
 * @param lights Whose it is
 * @param light Which side, where, and how strong
 * @returns It, placed
 * @internal
 */
export const placeNavigation = (
  lights: Lights,
  light: NavigationLightOptions,
): PlacedNavigation => ({
  at: light.at,
  on: light.on ?? true,
  side: light.side,
  intensityScale: light.intensityScale ?? 1,
  spill: light.spill ?? 1,
  color: chromaticityRgb(light.chromaticity ?? SIDE_COLOR[light.side]),

  // A few candela: they show, and light next to nothing
  point:
    (light.illuminates ?? false) ? createPointLight(lights, light.at) : null,
});

/**
 * @param lights Whose it is
 * @param light Where, and how it flashes
 * @returns It, placed
 * @internal
 */
export const placeFlash = (
  lights: Lights,
  light: AntiCollisionLightOptions,
): PlacedFlash => ({
  at: light.at,
  on: light.on ?? true,
  phaseSeconds: light.phaseSeconds ?? 0,
  effectiveCandelas: light.effectiveCandelas ?? ANTICOLLISION_CANDELAS,
  flashesPerMinute: light.flashesPerMinute ?? 60,
  pulse: light.pulse ?? XENON_FLASH,
  level: 0,
  color: chromaticityRgb(
    light.chromaticity ??
      (light.color === "white" ? planckian(XENON_KELVIN) : LED_RED),
  ),
  point:
    (light.illuminates ?? true) ? createPointLight(lights, light.at) : null,
});

/** What a beam points at: along a node's -Z, or forward, unless told */
const createTarget = (lights: Lights, light: LandingLightOptions): Object3D => {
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

/** A beam's material, at the lights' quality */
const createMaterial = (lights: Lights, uniforms: PlacedBeam["uniforms"]) =>
  createBeamMaterial({
    uniforms,
    steps: lights._quality.steps,
    backdrop: lights._backdrop,
  });

const createBeamMesh = (
  lights: Lights,
  uniforms: PlacedBeam["uniforms"],
): PlacedBeam["mesh"] => {
  const mesh = new Mesh(lights._beamGeometry, createMaterial(lights, uniforms));

  mesh.name = "LightsBeam";
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldAutoUpdate = false;
  mesh.renderOrder = 1;
  lights.volumes.add(mesh);

  return mesh;
};

/**
 * @param lights Whose it is
 * @param light Where, its lamp and what it is on
 * @returns It, placed
 * @internal
 */
export const placeLanding = (
  lights: Lights,
  light: LandingLightOptions,
): PlacedBeam => {
  const uniforms = createBeamUniforms();
  const target = createTarget(lights, light);
  const tangent = uniform(1) as unknown as PlacedBeam["tangent"];
  const inverse = uniform(
    new Vector2(1, 1),
  ) as unknown as PlacedBeam["inverse"];
  const point =
    (light.illuminates ?? true)
      ? createSpotLight(target, tangent, inverse)
      : null;

  if (point) hang(lights, point, light.at);

  const lamp = resolveLamp(light.lamp);

  const beam: PlacedBeam = {
    at: light.at,
    on: light.on ?? true,
    lamp,
    onGear: light.onGear ?? false,
    direction: light.direction ?? null,
    target,
    mesh: createBeamMesh(lights, uniforms),
    uniforms,
    tangent,
    inverse,
    isLit: false,
    color: chromaticityRgb(planckian(lamp.temperatureKelvin)),
    point,
    along: new Vector3(0, 0, -1),
    across: new Vector3(1, 0, 0),
    up: new Vector3(0, 1, 0),
  };

  beam.mesh.onBeforeRender = (renderer, scene) =>
    drawBeam(lights, beam, renderer as unknown as Renderer, scene);

  return beam;
};

/** Lay the glare for the lights there are, and the air for their beams */
const relist = (lights: Lights) => {
  lights._allLights = [
    ...lights._navigationLights,
    ...lights._flashLights,
    ...lights._beamLights,
  ];

  lights.glare.geometry.dispose();
  lights.glare.geometry = createGlareGeometry(lights._allLights.length);

  writeAir(lights);
};

const isBeam = (light: Placed): light is PlacedBeam => "mesh" in light;

const takeDown = (light: Placed) => {
  light.point?.removeFromParent();
  light.point?.dispose();

  if (!isBeam(light)) return;

  light.target.removeFromParent();
  light.mesh.removeFromParent();
  light.mesh.material.dispose();
};

/**
 * Put a placed light among its kind.
 * @param lights Whose it is
 * @param list Its kind's list
 * @param light The light
 * @returns Its switch, and how to take it off
 * @internal
 */
export const mount = <Light extends Placed>(
  lights: Lights,
  list: Light[],
  light: Light,
): MountedLight => {
  light.point?.color.setRGB(...light.color);
  list.push(light);
  relist(lights);

  return {
    get on() {
      return light.on;
    },
    set on(isOn: boolean) {
      light.on = isOn;
    },
    remove: () => {
      const at = list.indexOf(light);

      if (at < 0) return;

      list.splice(at, 1);
      takeDown(light);
      relist(lights);
    },
  };
};

/**
 * Take every light down.
 * @param lights Whose they are
 * @internal
 */
export const clearLights = (lights: Lights) => {
  for (const light of lights._allLights) takeDown(light);

  lights._navigationLights.length = 0;
  lights._flashLights.length = 0;
  lights._beamLights.length = 0;
  lights._allLights = [];
};

/**
 * Draw the beams at the lights' quality.
 * @param lights Whose they are
 * @internal
 */
export const remakeBeams = (lights: Lights) => {
  for (const { mesh, uniforms } of lights._beamLights) {
    const previous = mesh.material;

    mesh.material = createMaterial(lights, uniforms);
    previous.dispose();
  }
};
