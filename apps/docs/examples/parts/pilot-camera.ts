import { useInstance } from "@aeronautic/core/react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { type Camera, Euler, type Object3D, Quaternion } from "three";
import { useOrbit } from "../shared/orbit";

const RADIANS_PER_PIXEL = 0.004;
const MOST_ASIDE_RADIANS = 2.4;
const MOST_UP_RADIANS = 1.2;

/** A little down, to the middle of the HUD. */
const AHEAD_RADIANS = -0.07;

const clamp = (value: number, most: number) =>
  Math.min(Math.max(value, -most), most);

/** The pilot's head: at the seat's eye, turned by dragging. */
class PilotHead {
  protected readonly turn = new Euler(AHEAD_RADIANS, 0, 0, "YXZ");
  protected readonly turned = new Quaternion();

  readonly drag = (event: PointerEvent) => {
    if (event.buttons === 0) return;

    this.turn.y = clamp(
      this.turn.y + event.movementX * RADIANS_PER_PIXEL,
      MOST_ASIDE_RADIANS,
    );
    this.turn.x = clamp(
      this.turn.x + event.movementY * RADIANS_PER_PIXEL,
      MOST_UP_RADIANS,
    );
  };

  /** @hot */
  look(camera: Camera, eye: Object3D) {
    eye.updateWorldMatrix(true, false);
    camera.position.setFromMatrixPosition(eye.matrixWorld);
    camera.quaternion
      .setFromRotationMatrix(eye.matrixWorld)
      .multiply(this.turned.setFromEuler(this.turn));
    camera.updateMatrixWorld();
  }
}

/**
 * Puts the camera at the pilot's eye, once the aircraft has moved, and turns it
 * by dragging. The stage's own orbit is off meanwhile.
 */
export const usePilotCamera = (eye: Object3D) => {
  const { renderer, events } = useThree();
  const orbit = useOrbit();
  const head = useInstance(() => new PilotHead(), []);
  const element = (events.connected ?? renderer.domElement) as HTMLElement;

  useEffect(() => {
    if (!orbit) return;

    orbit.enabled = false;

    return () => {
      orbit.enabled = true;
    };
  }, [orbit]);

  useEffect(() => {
    element.addEventListener("pointermove", head.drag);

    return () => element.removeEventListener("pointermove", head.drag);
  }, [element, head]);

  useFrame(({ camera }) => head.look(camera, eye));
};
