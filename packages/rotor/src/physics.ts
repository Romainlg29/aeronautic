// The physics behind a rotor's effects, for tools, tests and anyone curious.
// The air itself is `@aeronautic/core`'s

export { bladeCoverage, seenChord } from "./bladeBlur";
export { fallSpeed, grainExtinction, liftedFlux } from "./lifting";
export {
  inducedVelocity,
  rotorThrust,
  solidity,
  type RotorDisc,
} from "./momentum";
export {
  downwashAt,
  frictionVelocity,
  outwash,
  wallJetHeight,
  wallJetSpeed,
  type Outwash,
  type OutwashInput,
} from "./outwash";
export { liftedByClay, liftThreshold } from "./surfaces";
export {
  coreRadius,
  corePressureDrop,
  tipCirculation,
  vortexCloud,
  wakeGeometry,
  type TipVortexInput,
  type VortexCloud,
  type WakeGeometry,
} from "./tipVortices";
