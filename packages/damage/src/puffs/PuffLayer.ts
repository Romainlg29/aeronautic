import {
  createQuadGeometry,
  DepthSort,
  EFFECT_RENDER_ORDER,
  SeenMiddle,
  sendQuads,
  writeSceneFog,
  type SceneBackdrop,
} from "@aeronautic/core";
import {
  Mesh,
  Vector3,
  type Camera,
  type InstancedBufferAttribute,
  type InstancedBufferGeometry,
  type Matrix4,
  type Object3D,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import type { PuffLook } from "../look";
import { createPuffMaterial } from "./puffMaterial";
import {
  createPuffUniforms,
  writePuffLook,
  type PuffUniforms,
} from "./puffUniforms";

/** Floats a puff takes: three attributes of four. */
const STRIDE = 12;
const ATTRIBUTES = ["puffCenter", "puffAxis", "puffLook"] as const;

/** What a glow's erosion is written as: the shader tells it by its sign. */
const GLOW = -1;

/**
 * One puff to lay. One is kept and rewritten, so a frame allocates none.
 * @internal
 */
export type Puff = {
  /** Where it is from the effect's origin, world axes, metres */
  position: Vector3;
  radiusMeters: number;

  /** Half its straight part, world axes, metres: zero for a ball */
  axis: Vector3;

  /** What its billows are drawn from */
  seed: number;

  /** 0 cold to 1 white hot. A glow's may go over */
  heat: number;
  opacity: number;

  /** How far it is worn away, 0 whole to 1 */
  erosion: number;

  /** How far its smoke has gone from its fresh colour to its faded one */
  faded: number;

  /** Only light, hiding nothing */
  isGlow: boolean;
};

/**
 * Turn a direction into the camera's axes, its length kept.
 * @hot
 */
const turn = (direction: Vector3, { elements }: Matrix4): Vector3 => {
  const { x, y, z } = direction;

  return direction.set(
    elements[0] * x + elements[4] * y + elements[8] * z,
    elements[1] * x + elements[5] * y + elements[9] * z,
    elements[2] * x + elements[6] * y + elements[10] * z,
  );
};

const createGeometry = (count: number) =>
  createQuadGeometry("puff", count, ATTRIBUTES);

/**
 * Every puff of an effect in one draw, laid for one camera, the furthest
 * first.
 * @internal
 */
export class PuffLayer {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;

  /** The puff to fill in before `add` */
  readonly puff: Puff = {
    position: new Vector3(),
    radiusMeters: 1,
    axis: new Vector3(),
    seed: 0,
    heat: 0,
    opacity: 1,
    erosion: 0,
    faded: 0,
    isGlow: false,
  };

  protected readonly uniforms: PuffUniforms = createPuffUniforms();
  protected readonly origin = new Vector3();
  protected readonly placed = new Vector3();
  protected readonly middle = new SeenMiddle();
  protected camera: Camera | null = null;

  protected capacity = 0;
  protected laid = 0;
  protected values = new Float32Array(0);
  protected order = new DepthSort(0);

  constructor(count: number, backdrop?: SceneBackdrop) {
    this.mesh = new Mesh(
      createGeometry(count),
      createPuffMaterial(this.uniforms, backdrop),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = EFFECT_RENDER_ORDER;
    this.reserve(count);
  }

  /** How many puffs were drawn last */
  get count(): number {
    return this.laid;
  }

  /** Make room for so many puffs. */
  resize(count: number) {
    if (count === this.capacity) return;

    this.mesh.geometry.dispose();
    this.mesh.geometry = createGeometry(count);
    this.reserve(count);
  }

  setLook(look: PuffLook) {
    writePuffLook(this.uniforms, look);
  }

  /**
   * Start laying the puffs one camera sees.
   * @param origin What the puffs' positions are from, in the world
   * @param camera The camera
   * @param scene The scene, for its fog
   * @hot
   */
  begin(origin: Matrix4, camera: Camera, scene: Object3D) {
    writeSceneFog(this.uniforms.fog, scene);
    this.camera = camera;
    this.placed.setFromMatrixPosition(camera.matrixWorld);
    this.origin.setFromMatrixPosition(origin).sub(this.placed);
    this.laid = 0;
    this.order.begin();
    this.middle.begin();
  }

  /**
   * Lay the puff, unless it is behind the camera or there is no room.
   * @hot
   */
  add() {
    const { puff, placed, values } = this;
    const toView = this.camera!.matrixWorldInverse;

    if (this.laid >= this.capacity || !(puff.radiusMeters > 0)) return;

    // From the camera before turning: far from the world's origin a float
    // would shake
    turn(placed.copy(puff.position).add(this.origin), toView);

    const reach = puff.radiusMeters + puff.axis.length();

    if (placed.z > reach) return;

    const at = this.laid * STRIDE;

    placed.toArray(values, at);
    values[at + 3] = puff.radiusMeters;
    this.order.add(this.laid, -placed.z);
    this.middle.add(placed.x, placed.y, placed.z, puff.radiusMeters);

    // One the camera flies into thins out, rather than cutting out
    const near = Math.min(Math.max(-placed.z / puff.radiusMeters, 0), 1);

    turn(placed.copy(puff.axis), toView).toArray(values, at + 4);
    values[at + 7] = puff.seed;
    values[at + 8] = puff.heat;
    values[at + 9] = puff.opacity * (puff.axis.lengthSq() > 0 ? 1 : near);
    values[at + 10] = puff.isGlow ? GLOW : Math.max(puff.erosion, 0);
    values[at + 11] = puff.faded;
    this.laid++;
  }

  /**
   * Send what was laid to the GPU, sorted, and sort it among the others.
   * @hot
   */
  end() {
    const { laid, order, values, mesh } = this;

    order.end();

    for (let block = 0; block < ATTRIBUTES.length; block++) {
      const attribute = mesh.geometry.getAttribute(
        ATTRIBUTES[block],
      ) as InstancedBufferAttribute;
      const target = attribute.array;

      // None is still one of no size: never drawn, the pipeline would be built
      // as the first puff shows, stalling that frame
      if (laid === 0) target.fill(0, 0, 4);

      for (let index = 0; index < laid; index++) {
        const from = order.at(index) * STRIDE + block * 4;
        const to = index * 4;

        target[to] = values[from];
        target[to + 1] = values[from + 1];
        target[to + 2] = values[from + 2];
        target[to + 3] = values[from + 3];
      }
    }

    sendQuads(mesh.geometry, ATTRIBUTES, laid);
    this.middle.sort(mesh, this.camera!.matrixWorld);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  protected reserve(count: number) {
    this.capacity = count;
    this.values = new Float32Array(count * STRIDE);
    this.order = new DepthSort(count);
  }
}
