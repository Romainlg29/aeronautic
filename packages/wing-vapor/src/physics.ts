// The aerodynamics and the condensation behind the vapour, for tools, tests
// and anyone curious. The air itself is `@aeronautic/core`'s

export {
  latticeLoading,
  SHAPE_STATIONS,
  shapePlanform,
  shapeStation,
  stationSpan,
  trapezoidShape,
  type WingShape,
  type WingStation,
} from "./wingShape";
export {
  cloudExtinction,
  condensate,
  condensationTable,
  CONDENSATION_MIN_RATIO,
  CONDENSATION_TEXELS,
  saturationRatio,
  type Condensate,
} from "./condensation";
export {
  angleOfAttackForLoad,
  breakdownAngles,
  breakdownFraction,
  criticalPressure,
  flightState,
  karmanTsien,
  liftCoefficient,
  liftSlope,
  planform,
  polhamus,
  pressureRatio,
  sweepAt,
  type FlightState,
  type Planform,
} from "./aerodynamics";
export { coneDeficit } from "./field/cone";
export { edgeAt, edgeDeficit, edgePath } from "./field/edgeVortices";
export { tipDeficit } from "./field/tipVortices";
export { vaporConstants, type VaporConstants } from "./shaderConstants";
export { vaporDeficit, vaporState } from "./vaporField";
export type { VaporMoment } from "./field/buildField";
export { wingDeficit } from "./field/wingSheet";
export {
  type CarriedLift,
  type EdgePath,
  type VaporField,
  type VaporGeometry,
  type VaporState,
} from "./vaporTypes";
export { liftedSpray, sprayExtinction, sprayFallSpeed } from "./spray/lifted";
export { surfaceWind } from "./spray/SeaWash";
