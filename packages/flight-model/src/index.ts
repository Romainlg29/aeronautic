// The flight model without React. The component is in
// `@aeronautic/flight-model/react`, and what a worker's file imports in
// `@aeronautic/flight-model/worker`

export { buildAircraft, createAircraft, measureShape } from "./aircraft";
export { createHelicopter } from "./helicopter";
export type {
  HelicopterOptions,
  MainRotorInput,
  RotorInput,
} from "./helicopterOptions";
export {
  type AircraftOptions,
  type AircraftShape,
  type EngineInput,
  type MeasureOptions,
  type PropellerInput,
  type WheelInput,
} from "./aircraftOptions";
export {
  type CollisionHull,
  type CollisionPoint,
  type CollisionShape,
  type CollisionState,
  type CollisionWheel,
  readCollisionShape,
} from "./collision/readCollisionShape";
export type { CapturedAddition, Carried } from "./capture/additions";
export { type CapturedDrag, capturedDrag } from "./capture/capturedDrag";
export { type CapturedLift, capturedLift } from "./capture/capturedLift";
export type {
  FlightLiftSpread,
  FlightLiftStrips,
} from "./capture/readLiftSpread";
export type { CapturedLiftSpread } from "./capture/spreadLift";
export type { CapturedBoom } from "./capture/readBoom";
export { type FlightData, readFlightData } from "./capture/readFlightData";
export {
  defaultFlightModelSettings,
  FlightModel,
  type GroundY,
  type PilotInput,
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
  AircraftPropeller,
  AircraftWheel,
  BodyContacts,
  CapturedAirframe,
  EngineSettings,
  FlightLimits,
  HelicopterLimits,
  HelicopterRotor,
  HelicopterRotors,
  LiftingSurface,
  PropellerTable,
  Vec3,
} from "./types";
export type { Placed } from "./placed";
export type { BladeShape } from "./blades/bladeTypes";
export type { BladeState, BodyContact, WheelContact } from "./writtenTypes";
