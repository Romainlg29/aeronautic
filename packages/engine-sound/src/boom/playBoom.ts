import type { Vector3 } from "three";
import { PANNED, ROUND_THE_HEAD } from "../voice/hearing";
import { boomSampleRate, createBoomWave } from "./boomWave";
import type { ShapedBoom } from "./sonicBoom";

/**
 * Play a boom once.
 * @param output What it is heard through
 * @param boom The boom
 * @param gain What its overpressure plays at, full scale being one
 * @param position Where it is heard from, in the listener's world
 * @internal
 */
export const playBoom = (
  output: AudioNode,
  boom: ShapedBoom,
  gain: number,
  position: Vector3,
) => {
  const { context } = output;
  const sampleRate = boomSampleRate(boom, context.sampleRate);
  const samples = createBoomWave(boom, sampleRate);
  const buffer = context.createBuffer(1, samples.length, sampleRate);
  const source = context.createBufferSource();
  const level = context.createGain();
  const around = context.createGain();
  const panner = context.createPanner();

  buffer.copyToChannel(samples, 0);
  source.buffer = buffer;
  level.gain.value = PANNED * gain;
  around.gain.value = ROUND_THE_HEAD / PANNED;
  panner.panningModel = "equalpower";
  panner.rolloffFactor = 0;
  panner.positionX.value = position.x;
  panner.positionY.value = position.y;
  panner.positionZ.value = position.z;

  source.connect(level);
  level.connect(panner);
  level.connect(around);
  panner.connect(output);
  around.connect(output);
  source.addEventListener("ended", () => {
    panner.disconnect();
    around.disconnect();
  });
  source.start();
};
