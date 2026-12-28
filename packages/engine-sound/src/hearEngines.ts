import type { FlightValues } from "@aeronautic/core";
import { type AudioListener, type Object3D, Quaternion, Vector3 } from "three";
import { playBoom } from "./boom/playBoom";
import type { EngineSound } from "./EngineSound";
import type { MountedEngine } from "./MountedEngine";
import { runEngine } from "./exhaust";
import { absorption, absorptionCutoff } from "./noise/absorption";
import { fanNoise } from "./noise/fanNoise";
import { jetNoise } from "./noise/jetNoise";
import { VOICE_PARTS, type VoicePart } from "./voice/EngineVoice";

// One frame of an aircraft's sound
// See docs/design/engine-sound.md

/** Most of the roar is made this many diameters aft of the nozzle. */
const SOURCE_DIAMETERS = 5;

/** The noise's peaks stand this far over its root mean square. */
const HEADROOM_DECIBELS = 18;

/** Under this it is not worth hearing. */
const FAINTEST_DECIBELS = 0;

const LEAST_DOPPLER = 0.25;
const MOST_DOPPLER = 4;

const scratchNozzle = new Vector3();
const scratchAhead = new Vector3();
const scratchTurn = new Quaternion();
const scratchPlace = new Vector3();

/** @hot */
const powerOf = (decibels: number): number => 10 ** (decibels / 10);

/**
 * Where an engine's nozzle is on the aircraft now, in its canonical frame.
 * @hot
 */
const placeNozzle = (
  sound: EngineSound,
  engine: MountedEngine,
  object: Object3D,
) => {
  engine.worldPosition(object, engine.offset);
  engine.offset
    .sub(scratchPlace.setFromMatrixPosition(object.matrixWorld))
    .applyQuaternion(scratchTurn.copy(sound._movement.now.attitude).invert());
};

/**
 * Work out what an engine sounds like at the listener, as it was when the
 * sound left it.
 * @returns Its power there, over the threshold of hearing's
 * @hot
 */
const listenTo = (
  sound: EngineSound,
  engine: MountedEngine,
  values: Readonly<FlightValues>,
): number => {
  const { source, ears, earsVelocity } = sound._movement;
  const { params, run, jet, fan, heard } = engine;

  runEngine(params, engine.throttleAt(source.slot), values, run);

  // The canonical frame's x runs aft
  scratchNozzle.copy(engine.offset);
  scratchNozzle.x += SOURCE_DIAMETERS * 2 * params.nozzleRadiusMeters;
  scratchNozzle.applyQuaternion(source.attitude).add(source.position);
  heard.subVectors(scratchNozzle, ears);

  const meters = Math.max(heard.length(), 2 * params.nozzleRadiusMeters);
  const speed = values.soundMetersPerSecond;

  scratchAhead.set(-1, 0, 0).applyQuaternion(source.attitude);

  const cosine = Math.min(Math.max(-heard.dot(scratchAhead) / meters, -1), 1);
  const approach = -source.velocity.dot(heard) / (meters * speed);
  const retreat = -earsVelocity.dot(heard) / (meters * speed);

  engine.doppler = Math.min(
    Math.max((1 - retreat) / Math.max(1 - approach, 1e-3), LEAST_DOPPLER),
    MOST_DOPPLER,
  );
  engine.cutoffHertz = absorptionCutoff(values, meters);
  engine.spreadDecibels = 20 * Math.log10(meters);

  jetNoise(run, values, cosine, jet);
  fanNoise(run, (Math.acos(cosine) * 180) / Math.PI, fan);

  const kept = -engine.spreadDecibels;

  return (
    powerOf(
      jet.mixingDecibels + kept - absorption(values, jet.mixingHertz) * meters,
    ) +
    powerOf(
      jet.shockDecibels + kept - absorption(values, jet.shockHertz) * meters,
    ) +
    powerOf(
      fan.hissDecibels + kept - absorption(values, fan.hissHertz) * meters,
    ) +
    powerOf(
      fan.toneDecibels + kept - absorption(values, fan.bladeHertz) * meters,
    ) +
    powerOf(
      fan.buzzDecibels + kept - absorption(values, fan.bladeHertz / 4) * meters,
    )
  );
};

/** @hot */
const playPart = (
  engine: MountedEngine,
  part: VoicePart,
  gain: number,
  hertz: number,
) => {
  engine.voice?.play(
    part,
    Number.isFinite(gain) ? gain : 0,
    hertz * engine.doppler,
  );
};

/**
 * Play what was worked out.
 * @param engine The engine
 * @param listener The ears
 * @param playedDecibels What every level is moved by, to full scale's
 * @hot
 */
const playEngine = (
  engine: MountedEngine,
  listener: AudioListener,
  playedDecibels: number,
) => {
  const { jet, fan, run } = engine;
  const moved = playedDecibels - engine.spreadDecibels;
  const roar = 10 ** ((jet.mixingDecibels + moved) / 20);
  const large = roar * Math.sqrt(jet.largeShare);

  playPart(
    engine,
    "fine",
    roar * Math.sqrt(1 - jet.largeShare),
    jet.mixingHertz,
  );
  playPart(
    engine,
    "large",
    large * Math.sqrt(1 - jet.crackleShare),
    jet.mixingHertz,
  );
  playPart(
    engine,
    "crackle",
    large * Math.sqrt(jet.crackleShare),
    jet.mixingHertz,
  );
  playPart(
    engine,
    "shock",
    10 ** ((jet.shockDecibels + moved) / 20),
    jet.shockHertz,
  );

  if (engine.params.fanBlades > 0) {
    playPart(
      engine,
      "hiss",
      10 ** ((fan.hissDecibels + moved) / 20),
      fan.hissHertz,
    );
    playPart(
      engine,
      "whine",
      10 ** ((fan.toneDecibels + moved) / 20),
      run.bladeHertz,
    );
    playPart(
      engine,
      "buzz",
      10 ** ((fan.buzzDecibels + moved) / 20),
      run.bladeHertz / engine.params.fanBlades,
    );
  }

  scratchPlace.setFromMatrixPosition(listener.matrixWorld).add(engine.heard);
  engine.voice?.place(scratchPlace, engine.cutoffHertz);
};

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

  mounted.onBoom?.(boom);

  // Started before the first click they would all wait, and play at once
  if (output.context.state !== "running") return;

  // Its peak plays where the peaks of a noise as high would
  const peak = 20 * Math.log10(boom.overpressurePascals / THRESHOLD_PASCALS);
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

  for (const { voice } of sound._engines) {
    for (const part of VOICE_PARTS) voice?.play(part, 0, 1);
  }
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
  const { _movement: movement, values, _engines: engines } = sound;

  movement.fly(object, sound._frame, values, deltaSeconds);
  movement.hear(listener, values.soundMetersPerSecond, deltaSeconds);

  for (const engine of engines) {
    placeNozzle(sound, engine, object);
    engine.record(movement.path.slot, values);
  }

  sound._boom?.record(movement.path.slot, values.loadFactor);
  if (movement.frontDelaySeconds >= 0) hearBoom(sound, listener);

  if (movement.delaySeconds < 0) {
    silence(sound);

    return;
  }

  let power = 0;

  for (const engine of engines) power += listenTo(sound, engine, values);

  const level = 10 * Math.log10(power);

  if (!(level > FAINTEST_DECIBELS)) {
    silence(sound);

    return;
  }

  sound._soundPressureDecibels = level;

  const played = underFullScale(sound, level) - HEADROOM_DECIBELS - level;

  for (const engine of engines) playEngine(engine, listener, played);
};
