import { type Camera, Vector3 } from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";

/** Takes the camera along with what it watches, wherever it is turned to. */
export class Chase {
  protected readonly seen = new Vector3();
  protected isStarted = false;

  /** @hot */
  follow(at: Vector3, camera: Camera, orbit: OrbitControls | null) {
    if (!orbit) return;

    // The camera is where the last flight left it, which can be far away
    if (!this.isStarted) this.seen.copy(orbit.target);

    camera.position.add(at).sub(this.seen);
    orbit.target.copy(at);
    orbit.update();

    this.isStarted = true;
    this.seen.copy(at);
  }
}
