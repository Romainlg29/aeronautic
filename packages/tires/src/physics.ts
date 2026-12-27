// The physics behind the smoke and the spray, for tools and tests: the wheel's
// spin-up, the rubber it costs, hydroplaning, the water thrown and the puffs

export {
  hydroplaningSpeed,
  isHydroplaning,
  rubberWorn,
  slideTread,
  slidingFriction,
  spinUpSeconds,
  tireLoad,
  treadWetness,
  wheelInertia,
  type RunwayGrip,
  type Slide,
} from "./spinUp";
export {
  dropDiameter,
  dropExtinction,
  dropFallSpeed,
  sprayElevation,
  sprayLaunchSpeed,
  waterDisplaced,
} from "./spray";
export {
  moveCloud,
  moveDrops,
  restingHeight,
  type CloudStart,
  type PuffMotion,
} from "./puffMotion";
