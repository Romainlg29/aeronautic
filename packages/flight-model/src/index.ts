// The flight model without React. The component is in
// `@aeronautic/flight-model/react`, and what a worker's file imports in
// `@aeronautic/flight-model/worker`

export { buildAircraft, createAircraft, measureShape } from "./aircraft";
export {
  type AircraftOptions,
  type AircraftShape,
  type EngineInput,
  type MeasureOptions,
} from "./aircraftOptions";
export type { CapturedAddition, Carried } from "./capture/additions";
export { type FlightData, readFlightData } from "./capture/readFlightData";
export {
  defaultFlightModelSettings,
  FlightModel,
  type PilotInput,
  type Placed,
  type FlightModelOptions,
  type FlightModelSettings,
} from "./FlightModel";
export type { Air } from "./stateLayout";
export type {
  BodyShape,
  ControlPanel,
  FinShape,
  MovingSurface,
} from "./measure";
export {
  breathesAir,
  engineThrust,
  noThrust,
  type Thrust,
  type ThrustConditions,
} from "./thrust";
export type {
  Aircraft,
  AircraftEngine,
  CapturedAirframe,
  EngineSettings,
  FlightLimits,
  LiftingSurface,
  Vec3,
} from "./types";
