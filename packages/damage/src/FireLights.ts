import { PointLight, Vector3, type Matrix4, type Object3D } from "three";
import type { PuffLook } from "./look";

/**
 * The scene's lights a fire hangs: a fixed pool, always visible, given each
 * frame to the first fires that ask. Three compiles every material again when
 * a light is shown or hidden; one at no intensity costs nothing.
 * @internal
 */
export class FireLights {
  protected lights: PointLight[] = [];
  protected used = 0;
  protected readonly parent: Object3D;
  protected readonly turned = new Vector3();

  constructor(parent: Object3D) {
    this.parent = parent;
  }

  /** Have so many lights. */
  resize(count: number) {
    if (count === this.lights.length) return;

    this.dispose();
    this.lights = Array.from({ length: count }, () => {
      const light = new PointLight(0xffffff, 0, 0, 2);

      light.name = "FireLight";

      return light;
    });

    for (const light of this.lights) this.parent.add(light);
  }

  setLook({ fireColor }: PuffLook) {
    for (const light of this.lights) light.color.setRGB(...fireColor);
  }

  /** @hot */
  begin() {
    this.used = 0;
  }

  /**
   * Light the scene from a fire, while there is a light left.
   * @param position Where it is from the parent, world axes, metres
   * @param candelas How bright
   * @param toParent The world's matrix to the parent's frame
   * @hot
   */
  add(position: Vector3, candelas: number, toParent: Matrix4) {
    if (this.used >= this.lights.length || candelas <= 0) return;

    const light = this.lights[this.used++];
    const { x, y, z } = position;
    const { elements } = toParent;

    // A direction from the parent's own origin: turned, not moved
    this.turned.set(
      elements[0] * x + elements[4] * y + elements[8] * z,
      elements[1] * x + elements[5] * y + elements[9] * z,
      elements[2] * x + elements[6] * y + elements[10] * z,
    );
    light.position.copy(this.turned);
    light.intensity = candelas;
  }

  /** Put out the lights nothing asked for. @hot */
  end() {
    for (let index = this.used; index < this.lights.length; index++) {
      this.lights[index].intensity = 0;
    }
  }

  dispose() {
    for (const light of this.lights) {
      light.removeFromParent();
      light.dispose();
    }

    this.lights = [];
  }
}
