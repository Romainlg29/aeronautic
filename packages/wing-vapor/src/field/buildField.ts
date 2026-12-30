import {
  AIR_GAMMA,
  type MoistAir,
  planform,
  sweepAt,
  vortexLiftLeft,
  SHAPE_STATIONS,
  type WingShape,
} from "@aeronautic/core";
import {
  VORTEX_SPACING,
  flightState,
  solvedFlightState,
  type FlightState,
} from "../aerodynamics";
import { moistest } from "../condensation";
import type { SolvedLift } from "../solved/liftSpread";
import type { SolvedLoading } from "../solved/SolvedLoading";
import type { TrailHistory } from "../trails";
import type { VaporAir, VaporAirframe, VaporFlight, VaporLook } from "../types";
import {
  CANARD_LOADING,
  CONE_SHOCK_THICKNESS,
  DEGREE,
  EDGE_LOCAL_MACH,
  EDGE_ROLLED,
  EDGE_SUCTION,
  EVAPORATION_SECONDS,
  LEADING_EDGE_VORTEX_HEIGHT,
  MAX_BIAS,
  MAX_SECOND_SHARE,
  REFERENCE_DROPLET_METERS,
  ROLLUP_COEFFICIENT,
  ROLLUP_SPANS,
  SUPERSONIC_FADE,
  TAIL_LOADING,
  TIP_START_CORE,
  VORTEX_EDDY_VISCOSITY,
} from "../vaporConstants";
import { type VaporField } from "../vaporTypes";
import { clamped, smoothstep } from "../math";
import { leastEdgeCos } from "../leastEdgeCos";
import { condensingDeficit } from "./condensing";
import { expansionDeficit } from "./wingSheet";
import { edgeExtent } from "./edgeVortices";

const TIP = SHAPE_STATIONS - 1;

/**
 * What the vapour is worked out from, at one moment of flight.
 */
export type VaporMoment = {
  airframe: VaporAirframe;

  /** Its speed and its angles */
  flight: VaporFlight;

  /** The day */
  air: VaporAir;

  /** How uneven the moisture is */
  look: Pick<VaporLook, "humiditySpread"> &
    Partial<Pick<VaporLook, "dropletRadiusMeters">>;

  /** The wing as a table, if captured. The airframe's trapezoid by default */
  shape?: WingShape;

  /** What it lifts, if captured. The fitted wing's by default */
  lift?: SolvedLift | null;

  /** `lift` worked out along this shape: made from the two when left out. @internal */
  solved?: SolvedLoading | null;

  /**
   * The aircraft's path through the air, for the trails to follow. Without
   * one they run straight back along the free stream
   */
  history?: TrailHistory;
};

/** The moment, with what every part of the field reads off it */
type Setting = {
  moment: VaporMoment;
  air: MoistAir;
  state: FlightState;
  shape: WingShape;
  speed: number;
  areaSquareMeters: number;
};

/** One lifting surface, as its tip vortices see it */
type Surface = {
  spanMeters: number;
  tipChordMeters: number;
  circulation: number;
};

/** How much harder one side is loaded than the other */
const biases = ({ moment, shape, speed }: Setting) => {
  const { flight, airframe, solved } = moment;

  if (solved) return { rollBias: 0, slipBias: solved.sideBias };

  const alpha = Math.abs(flight.angleOfAttackRadians);
  const rollRate = flight.rollRateRadiansPerSecond ?? 0;
  const sideslip = flight.sideslipRadians ?? 0;

  return {
    rollBias: clamped(
      (rollRate * shape.semispanMeters) / (speed * Math.max(alpha, 2 * DEGREE)),
      -MAX_BIAS,
      MAX_BIAS,
    ),
    slipBias: clamped(
      2 * sideslip * Math.tan(airframe.leadingEdgeSweepRadians),
      -MAX_BIAS,
      MAX_BIAS,
    ),
  };
};

/**
 * The share of the lift a second surface carries: a canard near its area's
 * and more, being loaded harder; a tailplane trims, and carries little.
 */
const secondShare = ({ shape, areaSquareMeters }: Setting): number => {
  const { secondary } = shape;

  if (!secondary) return 0;

  const loading = secondary.kind === "canard" ? CANARD_LOADING : TAIL_LOADING;

  return Math.min(
    (secondary.areaSquareMeters / Math.max(areaSquareMeters, 1e-3)) * loading,
    MAX_SECOND_SHARE,
  );
};

/** What one surface's tip vortices are, whichever it is */
const tipVortex = (setting: Setting, surface: Surface) => {
  const { airframe } = setting.moment;
  const { spanMeters, tipChordMeters, circulation } = surface;
  const core2 = (airframe.tipCoreRadius * spanMeters) ** 2;

  return {
    circulation: airframe.tipCoreShare * circulation,
    core2,
    start2: Math.min((TIP_START_CORE * tipChordMeters) ** 2, core2),
    growth: (4 * VORTEX_EDDY_VISCOSITY * circulation) / setting.speed,

    // A pair of vortices sinks each other at Γ / 2πb'
    descent:
      circulation / (2 * Math.PI * VORTEX_SPACING * spanMeters) / setting.speed,
  };
};

/** How far behind the wing the sheet takes to roll up, in spans */
const rollupSpans = ({ state, shape, areaSquareMeters }: Setting): number =>
  clamped(
    (ROLLUP_COEFFICIENT * (shape.semispanMeters * 2) ** 2) /
      Math.max(areaSquareMeters, 1e-3) /
      Math.max(Math.abs(state.liftCoefficient), 1e-3),
    ...ROLLUP_SPANS,
  );

const wingTips = (setting: Setting) => {
  const { state, shape } = setting;
  // A solved wing's circulation is its own already
  const isShared = shape.secondary?.kind === "canard" && !setting.moment.solved;
  const spanMeters = shape.semispanMeters * 2;
  const tipChordMeters = Math.max(shape.chordMeters[TIP], 1e-3);

  // The wing carries what a canard does not
  const vortex = tipVortex(setting, {
    spanMeters,
    tipChordMeters,
    circulation:
      state.tipCirculation * (isShared ? 1 - secondShare(setting) : 1),
  });

  return {
    tipLeadingMeters: shape.leadingMeters[TIP],
    tipChordMeters,
    tipHeightMeters: shape.midMeters[TIP],
    tipCirculation: vortex.circulation,
    tipCore2SquareMeters: vortex.core2,
    tipStart2SquareMeters: vortex.start2,
    tipRollupMeters: rollupSpans(setting) * spanMeters,
    tipGrowthMeters: vortex.growth,
    tipDescent: vortex.descent,
    tipReachMeters: 0,
    tipBoundMeters: 0,
    trailSpacingMeters: 1,
  };
};

const NO_SURFACE = {
  semispanMeters: 1,
  tipLeadingMeters: 0,
  tipChordMeters: 1,
  tipHeightMeters: 0,
};

const secondTips = (setting: Setting) => {
  const { state, shape } = setting;
  const { secondary } = shape;
  const { solved } = setting.moment;
  const surface = secondary ?? NO_SURFACE;
  const spanMeters = secondary ? secondary.semispanMeters * 2 : 1;
  const vortex = tipVortex(setting, {
    spanMeters,
    tipChordMeters: secondary?.tipChordMeters ?? 0,

    // Its lift over ρ V π/4 of its span. With none, the rest is the body's
    circulation:
      solved && secondary
        ? (setting.speed * Math.abs(solved.restSquareMeters)) /
          (2 * VORTEX_SPACING * spanMeters)
        : (state.tipCirculation *
            secondShare(setting) *
            shape.semispanMeters *
            2) /
          spanMeters,
  });

  return {
    secondSemispanMeters: surface.semispanMeters,
    secondTipLeadingMeters: surface.tipLeadingMeters,
    secondTipChordMeters: surface.tipChordMeters,
    secondTipHeightMeters: surface.tipHeightMeters,
    secondCirculation: vortex.circulation,
    secondCore2SquareMeters: vortex.core2,
    secondStart2SquareMeters: vortex.start2,
    secondRollupMeters: rollupSpans(setting) * spanMeters,
    secondGrowthMeters: vortex.growth,
    secondDescent: vortex.descent,
    secondReachMeters: 0,
    secondBoundMeters: 0,
    secondSpacingMeters: 1,
  };
};

const wingSurface = ({ moment, state, shape, areaSquareMeters }: Setting) => {
  const { airframe, flight, solved } = moment;
  const alpha = Math.abs(flight.angleOfAttackRadians);
  const meanChord = areaSquareMeters / (shape.semispanMeters * 2);

  // Simple sweep theory credits a swept wing with all of its sweep. One of
  // low aspect ratio, whose isobars unsweep at its root and tip, keeps about
  // half: cos Λₑ = √cos Λ½
  const effectiveCos = Math.sqrt(Math.cos(sweepAt(airframe, 0.5)));

  return {
    semispanMeters: shape.semispanMeters,
    rootSpanMeters: shape.rootSpanMeters,
    separation:
      clamped(2 * airframe.leadingEdgeSharpness, 0, 1) *
      smoothstep(3 * DEGREE, 8 * DEGREE, alpha),
    sectionLiftMeters:
      solved?.scaleMeters ??
      Math.max(state.potentialLiftCoefficient, 0) * meanChord,
    reachChordMeters: Math.max(meanChord, 0.05),
    cos2Sweep: Math.max(effectiveCos, 0.05),
    edgeCos: leastEdgeCos(shape),
    normalMach: state.mach * Math.sqrt(effectiveCos),
    wingBoundMeters: 0,
  };
};

/**
 * How deep the leading-edge vortices' wells are before they burst. Its suction
 * is fed by the attached flow's as well as by its own lift.
 */
const edgeWell = ({ state }: Setting): number => {
  const { mach, breakdown } = state;
  const vortex = state.vortexLiftCoefficient / vortexLiftLeft(breakdown);
  const lifts = state.potentialLiftCoefficient * vortex;
  const linear =
    (AIR_GAMMA / 2) *
    mach *
    mach *
    EDGE_SUCTION *
    Math.sqrt(Math.max(lifts, 0));
  const most = Math.max(expansionDeficit(mach, EDGE_LOCAL_MACH), 1e-3);

  return most * (1 - Math.exp(-linear / most));
};

/**
 * How far the leading-edge vortices have rolled up. Conical flow scales with
 * the angle of attack over the angle the edge leaves the stream at.
 */
const edgeRolled = ({ moment }: Setting): number => {
  const alpha = Math.max(moment.flight.angleOfAttackRadians, 0);
  const sweep = moment.airframe.leadingEdgeSweepRadians;

  return clamped((Math.tan(alpha) * Math.tan(sweep)) / EDGE_ROLLED, 0.1, 1);
};

const leadingEdge = (setting: Setting) => {
  const { moment, state, shape } = setting;
  const { airframe, flight } = moment;
  const alpha = flight.angleOfAttackRadians;

  // From where it leaves the body to the tip
  const { apexMeters: apex, lengthMeters: length } = edgeExtent(shape);

  return {
    edgeApexMeters: apex,
    edgeWell: alpha > 0 && length > 1e-3 ? edgeWell(setting) : 0,
    edgeLengthMeters: length,
    edgeCore: airframe.leadingEdgeCoreRadius * edgeRolled(setting),
    edgeHeight: LEADING_EDGE_VORTEX_HEIGHT * Math.max(Math.sin(alpha), 0),
    edgeBurstMeters: state.breakdown * length,
    edgeBoundMeters: 0,
  };
};

const body = ({ moment: { airframe }, state }: Setting) => ({
  noseMeters: airframe.noseMeters,
  bodyLengthMeters: Math.max(airframe.fuselageLengthMeters, 1e-3),
  bodyRadiusMeters: airframe.fuselageRadiusMeters,
  bodyHeightMeters: airframe.fuselageHeightMeters,
  coneStrength: 0,
  coneShock: 0,
  coneShockWidth: CONE_SHOCK_THICKNESS,
  coneFade: 1 - smoothstep(...SUPERSONIC_FADE, state.mach),
  coneBoundMeters: 0,
});

const stream = ({ moment, air, state, speed }: Setting) => {
  const { flight, look } = moment;
  const alpha = flight.angleOfAttackRadians;
  const sideslip = flight.sideslipRadians ?? 0;
  const wettest = moistest(air, look.humiditySpread);
  const droplet = look.dropletRadiusMeters ?? REFERENCE_DROPLET_METERS;

  return {
    mach: state.mach,
    speedMetersPerSecond: speed,
    cosAlpha: Math.cos(alpha) * Math.cos(sideslip),
    sinAlpha: Math.sin(alpha) * Math.cos(sideslip),
    flowZ: -Math.sin(sideslip),
    vortexKelvin:
      air.densityKilogramsPerCubicMeter /
      (8 * Math.PI * Math.PI * air.pressurePascals),
    saturationDeficit: condensingDeficit(air, wettest),
    evaporationMeters:
      speed * EVAPORATION_SECONDS * (droplet / REFERENCE_DROPLET_METERS) ** 2,
  };
};

/**
 * Every number the field is rebuilt from, but how far each part reaches: the
 * bounds are worked out from it.
 * @param moment The moment of flight
 * @param air The air at it
 * @param shape The wing
 * @returns The field, and the flight worked out
 * @internal
 */
export const buildField = (
  moment: VaporMoment,
  air: MoistAir,
  shape: WingShape,
): { field: VaporField; flight: FlightState } => {
  const { airframe, flight } = moment;
  const { solved } = moment;
  const state = solved
    ? solvedFlightState(airframe, flight, air, solved)
    : flightState(airframe, flight, air, moment.lift);
  const setting: Setting = {
    moment,
    air,
    state,
    shape,
    speed: Math.max(flight.airspeedMetersPerSecond, 1e-3),
    areaSquareMeters: planform(airframe).areaSquareMeters,
  };

  return {
    flight: state,
    field: {
      ...stream(setting),
      ...biases(setting),
      ...wingSurface(setting),
      ...wingTips(setting),
      ...secondTips(setting),
      ...leadingEdge(setting),
      ...body(setting),
    },
  };
};
