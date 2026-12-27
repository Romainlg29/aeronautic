import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import { AudioListener, type Camera } from "three";
import type { EngineSound } from "../EngineSound";

/** The listeners put on cameras here, and how many sounds use each. */
const shared = new WeakMap<
  Camera,
  { listener: AudioListener; users: number }
>();

const isListener = (child: object): child is AudioListener =>
  (child as { type?: string }).type === "AudioListener";

/**
 * The listener on a camera: the app's own, or one put there until the last
 * sound that uses it lets go.
 * @param camera The camera
 * @returns It, and how to let go
 */
const acquireListener = (camera: Camera): [AudioListener, () => void] => {
  const known = shared.get(camera);
  const own = known ? undefined : camera.children.find(isListener);

  if (own) return [own, () => {}];

  const entry = known ?? { listener: new AudioListener(), users: 0 };

  if (!known) {
    shared.set(camera, entry);
    camera.add(entry.listener);
  }

  entry.users++;

  return [
    entry.listener,
    () => {
      entry.users--;

      if (entry.users > 0) return;

      shared.delete(camera);
      entry.listener.removeFromParent();
      entry.listener.gain.disconnect();
    },
  ];
};

/**
 * Hear a sound from the listener given, or from the camera's.
 * @param sound The sound
 * @param given The component's `listener`
 * @internal
 */
export const useEars = (
  sound: EngineSound,
  given: AudioListener | null | undefined,
) => {
  const camera = useThree((state) => state.camera);

  useLayoutEffect(() => {
    if (given !== undefined) {
      sound.setListener(given);

      return () => sound.setListener(null);
    }

    const [listener, release] = acquireListener(camera);

    sound.setListener(listener);

    return () => {
      sound.setListener(null);
      release();
    };
  }, [sound, camera, given]);
};

const GESTURES = ["pointerdown", "keydown", "touchend"] as const;

/**
 * Let it play from the page's first click or key press, which is when a
 * browser allows it.
 * @param sound The sound
 * @internal
 */
export const useResumeOnGesture = (sound: EngineSound) => {
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;

    const resume = () => {
      if (!sound.state.isPlaying) void sound.resume();
    };

    for (const gesture of GESTURES) window.addEventListener(gesture, resume);

    return () => {
      for (const gesture of GESTURES) {
        window.removeEventListener(gesture, resume);
      }
    };
  }, [sound]);
};
