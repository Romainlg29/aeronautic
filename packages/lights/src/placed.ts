import type {
  PointLight,
  SpotLight,
  Object3D,
  Mesh,
  Vector2,
  Vector3,
  BufferGeometry,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import type { Lamp } from "./beam";
import type { BeamUniforms } from "./beamUniforms";
import type { NavigationSide, NavigationStrength } from "./navigation";
import type { Pulse } from "./flash";
import type { LightMount } from "./types";

type Rgb = readonly [number, number, number];

/**
 * A light as placed, with what it is drawn with
 * @internal
 */
export type Placed = {
  at: LightMount;
  color: Rgb;

  /** Its switch */
  on: boolean;

  /** Lighting the scene, if asked to */
  point: PointLight | SpotLight | null;
};

/** @internal */
export type PlacedNavigation = Placed &
  NavigationStrength & { side: NavigationSide };

/** @internal */
export type PlacedFlash = Placed & {
  phaseSeconds: number;
  effectiveCandelas: number;
  flashesPerMinute: number;
  pulse: Pulse;

  /** Its brightness now, as a share of its effective intensity */
  level: number;
};

/** @internal */
export type PlacedBeam = Placed & {
  lamp: Lamp;
  onGear: boolean;
  direction: readonly [number, number, number] | null;
  target: Object3D;
  mesh: Mesh<BufferGeometry, MeshBasicNodeMaterial>;
  uniforms: BeamUniforms;
  tangent: { value: number };
  inverse: { value: Vector2 };
  /** Switched on, and its gear down */
  isLit: boolean;

  /** Its axes in the world, as last placed */
  along: Vector3;
  across: Vector3;
  up: Vector3;
};

/**
 * What of the renderer the lights read
 * @internal
 */
export type Renderer = {
  info: { frame: number };
  getDrawingBufferSize: (target: Vector2) => Vector2;

  /** The camera's exposure, applied before the tone curve */
  toneMappingExposure?: number;
};
