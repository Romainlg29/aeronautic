// The flight model without React: an aircraft from its model and its engines,
// and the simulation that flies it. The component is in
// `@aeronautic/flight-model/react`, and what a worker's file imports in
// `@aeronautic/flight-model/worker`

export {
  build_aircraft,
  create_aircraft,
  measure_shape,
  type AircraftOptions,
  type AircraftShape,
  type EngineInput,
  type MeasureOptions,
} from "./aircraft";
export {
  Simulation,
  type PilotInput,
  type Placed,
  type SimulationOptions,
} from "./simulation";
export type { Air } from "./dynamics";
export type {
  BodyShape,
  ControlPanel,
  FinShape,
  MovingSurface,
} from "./measure";
export { breathes_air, engine_thrust, no_thrust, type Thrust } from "./thrust";
export type {
  Aircraft,
  AircraftEngine,
  EngineSettings,
  FlightLimits,
  LiftingSurface,
  Vec3,
} from "./types";
