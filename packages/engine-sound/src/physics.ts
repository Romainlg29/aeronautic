// The physics behind the sound, for tools, tests and anyone curious: the
// engine's cycle, its jet's and its fan's noise, the wind's on the airframe and its
// sonic boom, the air's absorption, and the path a sound is heard from

export {
  createEngineRun,
  runEngine,
  type EngineAir,
  type EngineRun,
} from "./exhaust";
export { createJetNoise, jetNoise, type JetNoise } from "./noise/jetNoise";
export { createFanNoise, fanNoise, type FanNoise } from "./noise/fanNoise";
export { sonicBoom, type BoomFlight, type SonicBoom } from "./boom/sonicBoom";
export { absorption, type AbsorbingAir } from "./noise/absorption";
export {
  fineEddySpectrum,
  hissSpectrum,
  largeEddySpectrum,
  shockSpectrum,
  type Spectrum,
} from "./noise/spectra";
export { createNoise, type NoiseOptions } from "./noise/synthesis";
export { SoundPath, type Listening, type SoundSource } from "./path/SoundPath";
export {
  createBladeNoise,
  type BladeNoise,
  type BladeNoiseAir,
  type BladeNoiseDirection,
  type TurningBlades,
} from "./blades/bladeNoiseTypes";
export { propellerNoise } from "./blades/propellerNoise";
export { rotorNoise } from "./blades/rotorNoise";
export { rushSpectrum } from "./blades/bladeRush";
export {
  AIRFLOW_VOICES,
  airflowSources,
  type AirflowSource,
  type AirflowVoiceName,
} from "./airflow/airflowSources";
export {
  airflowNoise,
  createAirflowNoise,
  type AirflowAir,
  type AirflowDirection,
  type AirflowNoise,
} from "./airflow/airflowNoise";
