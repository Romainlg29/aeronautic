import type { Atmosphere } from "@earthkit/globe";
import { BackSide, type Matrix4, Mesh, Scene, SphereGeometry } from "three";
import { Fn, positionWorld, uniform, vec4 } from "three/tsl";
import {
  type CubeRenderTarget,
  MeshBasicNodeMaterial,
  PMREMGenerator,
  type WebGPURenderer,
} from "three/webgpu";
import { groundRadiance } from "./atmosphere-ground";
import type { EarthCamera } from "./earth-frame";

/**
 * What metal and paint reflect: the sky round the camera, without the sun,
 * which is a light of its own, and the ground under it.
 */
export class SkyEnvironment {
  protected readonly scene = new Scene();
  protected readonly dome: Mesh<SphereGeometry, MeshBasicNodeMaterial>;
  protected readonly generator: PMREMGenerator;
  protected target: CubeRenderTarget | null = null;

  constructor(
    renderer: WebGPURenderer,
    atmosphere: Atmosphere,
    view: { camera: EarthCamera; worldToEarth: Matrix4 },
  ) {
    const { context } = atmosphere;
    const camera = context.createCameraNodes(view.camera);
    const worldToEarth = uniform(view.worldToEarth);
    const material = new MeshBasicNodeMaterial({ side: BackSide });

    material.colorNode = Fn(() => {
      const direction = worldToEarth
        .mul(vec4(positionWorld.normalize(), 0))
        .xyz.normalize()
        .toConst();
      const sky = context.getSkyRadiance(
        camera,
        camera.positionKilometers,
        direction,
      );

      return vec4(sky.add(groundRadiance(atmosphere, camera, direction)), 1);
    })();
    this.dome = new Mesh(new SphereGeometry(10), material);
    this.scene.add(this.dome);
    this.generator = new PMREMGenerator(renderer);
  }

  /** Draws it again, for a sun or an altitude that moved. */
  update() {
    this.target = this.generator.fromScene(this.scene, 0, 0.1, 100, {
      renderTarget: this.target,
    });

    return this.target.texture;
  }

  dispose() {
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.target?.dispose();
    this.generator.dispose();
  }
}
