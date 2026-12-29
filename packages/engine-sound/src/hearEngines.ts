import { type AudioListener, type Object3D, Vector3 } from "three";
import { playBoom } from "./boom/playBoom";
import type { EngineSound } from "./EngineSound";

// One frame of an aircraft's sound
// See docs/design/engine-sound.md

/** The noise's peaks stand this far over its root mean square. */
const HEADROOM_DECIBELS = 18;

/** Under this it is not worth hearing. */
const FAINTEST_DECIBELS = 0;

const scratchPlace = new Vector3();

/**
 * How far under full scale a level plays: the ear's and the recordist's say,
 * which brings loud and faint closer.
 * @hot
 */
const underFullScale = ({ _look: look }: EngineSound, decibels: number) =>
  Math.min(decibels - look.fullScaleDecibels, 0) * (1 - look.adaptation);

/** The threshold of hearing, which decibels count from. */
const THRESHOLD_PASCALS = 2e-5;

/** Play the shock wave that has just come by. */
const hearBoom = (sound: EngineSound, listener: AudioListener) => {
  const { _boom: mounted, _movement: movement, _output: output } = sound;
  const boom = mounted?.arrive(movement, sound.values);

  if (!mounted || !boom || !output) return;

  const { overpressurePascals, durationSeconds, delaySeconds } = boom;

  mounted.onBoom?.({ overpressurePascals, durationSeconds, delaySeconds });

  // Started before the first click they would all wait, and play at once
  if (output.context.state !== "running") return;

  // Its peak plays where the peaks of a noise as high would
  const peak = 20 * Math.log10(overpressurePascals / THRESHOLD_PASCALS);
  const gain = 10 ** (underFullScale(sound, peak - HEADROOM_DECIBELS) / 20);

  scratchPlace.setFromMatrixPosition(listener.matrixWorld).add(mounted.heard);
  playBoom(output, boom, gain, scratchPlace);
};

/**
 * Play nothing.
 * @param sound Whose it is
 * @hot
 * @internal
 */
export const silence = (sound: EngineSound) => {
  sound._soundPressureDecibels = -Infinity;

  for (const { voice } of sound._sources) voice?.silence();
};

/**
 * Hear an aircraft's engines as they are now.
 * @param sound Whose they are
 * @param object The aircraft
 * @param listener The ears
 * @param deltaSeconds How long the frame was
 * @hot
 * @internal
 */
export const hearEngines = (
  sound: EngineSound,
  object: Object3D,
  listener: AudioListener,
  deltaSeconds: number,
) => {
  const { _movement: movement, values, _sources: sources } = sound;

  movement.fly(object, sound._frame, values, deltaSeconds);
  movement.hear(listener, values.soundMetersPerSecond, deltaSeconds);

  for (const source of sources) {
    source.placeOn(object, movement.now.attitude);
    source.record(movement.path.slot, values);
  }

  sound._boom?.record(movement.path.slot, values.loadFactor);
  if (movement.frontDelaySeconds >= 0) hearBoom(sound, listener);

  if (movement.delaySeconds < 0) {
    silence(sound);

    return;
  }

  let power = 0;

  for (const source of sources) power += source.listen(movement, values);

  const level = 10 * Math.log10(power);

  if (!(level > FAINTEST_DECIBELS)) {
    silence(sound);

    return;
  }

  sound._soundPressureDecibels = level;

  const played = underFullScale(sound, level) - HEADROOM_DECIBELS - level;

  for (const source of sources) {
    source.play(played);
    scratchPlace.setFromMatrixPosition(listener.matrixWorld).add(source.heard);
    source.voice?.place(scratchPlace, source.cutoffHertz);
  }
};
