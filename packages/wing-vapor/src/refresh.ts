import { linearRgb } from "@aeronautic/core";
import type { WingVapor } from "./WingVapor";
import { condensationTable } from "./condensation";
import { clamped } from "./math";
import { vaporConstants } from "./shaderConstants";
import { vaporTubes } from "./tubes";
import { solvedLoading } from "./solved/SolvedLoading";
import { NO_BOX, vaporState } from "./vaporField";
import {
  writeLoading,
  writeShapeTexture,
  writeTrailTexture,
  writeVaporTable,
} from "./vaporTextures";
import type { VaporState } from "./vaporTypes";
import { writeVaporField } from "./vaporUniforms";
import { trapezoidShape } from "@aeronautic/core";

/**
 * Hand the light and the droplets to the shader.
 * @param vapor Whose they are
 * @internal
 */
export const writeLook = ({ _look: look, uniforms }: WingVapor) => {
  uniforms.sun.value
    .fromArray(linearRgb(look.sunColor))
    .multiplyScalar(look.sunIntensity);
  uniforms.sky.value
    .fromArray(linearRgb(look.skyColor))
    .multiplyScalar(look.skyIntensity);
  uniforms.exposure.value = look.exposure;

  // A gram per cubic metre of droplets this size: 3 w / 2 ρ r
  uniforms.extinction.value =
    (3 * 1e-3) / (2 * 1000 * Math.max(look.dropletRadiusMeters, 1e-8));
  uniforms.anisotropy.value = clamped(look.anisotropy, -0.95, 0.95);
  uniforms.eddyMeters.value = Math.max(look.eddyMeters, 1e-3);
  uniforms.shutterSeconds.value = Math.max(look.shutterSeconds, 0);
};

/** Nothing that can fog: boxes of no size, which draw nothing */
const writeBoxes = (vapor: WingVapor, state: VaporState) => {
  const { uniforms, _effects: effects } = vapor;
  const box = state.visible ? state.bounds : NO_BOX;
  const wing = state.visible && effects.wingSheet ? state.wingBox : NO_BOX;

  uniforms.boxMin.value.fromArray(box.min);
  uniforms.boxMax.value.fromArray(box.max);
  uniforms.bounds.wingMin.value.fromArray(wing.min);
  uniforms.bounds.wingMax.value.fromArray(wing.max);

  if (state.visible) vapor._tubes = vaporTubes(state, effects);
};

/** The table only changes with the day, and the humidity's spread */
const writeTable = (vapor: WingVapor, state: VaporState) => {
  const { _air: air, _look: look } = vapor;
  const key = [
    air.altitudeMeters,
    air.temperatureOffsetKelvin,
    air.relativeHumidity,
    look.humiditySpread,
  ].join();

  if (key === vapor._tableKey) return;

  vapor._tableKey = key;
  writeVaporTable(
    vapor._table,
    condensationTable(state.air, look.humiditySpread),
  );
};

/** The wing's tables, or only what this moment of flight changes of them */
const writeShape = (
  vapor: WingVapor,
  { shape, path }: VaporState,
  isRebuilt: boolean,
) => {
  const version = vapor._solved?.version ?? 0;

  if (isRebuilt) writeShapeTexture(vapor._shapeTexture, shape, path);
  else if (version !== vapor._writtenVersion) {
    writeLoading(vapor._shapeTexture, shape, path);
  }

  vapor._writtenVersion = version;
};

/**
 * Work the physics out again, and hand it to the shader.
 * @param vapor Whose it is
 * @returns Its state
 * @internal
 */
export const refresh = (vapor: WingVapor): VaporState => {
  const { _airframe: airframe, _flight: flight, uniforms } = vapor;

  // The wing's table only changes with the airframe or a capture, and its
  // lattice is the one thing here that is not free
  const isRebuilt = vapor._shape === null;

  vapor._shape ??= vapor._capture?.shape ?? trapezoidShape(airframe);

  if (isRebuilt) vapor._solved = solvedLoading(vapor._lift, vapor._shape);

  const state = vaporState({
    airframe,

    // A roll the flight does not give is the one the attitude shows
    flight:
      flight.rollRateRadiansPerSecond === undefined
        ? { ...flight, rollRateRadiansPerSecond: vapor._rollRate }
        : flight,
    air: vapor._air,
    look: vapor._look,
    shape: vapor._shape,
    lift: vapor._lift,
    solved: vapor._solved,
    history: vapor._history,
  });

  writeTrailTexture(vapor._trailTexture, state.trails, state.secondTrails);

  writeShape(vapor, state, isRebuilt);
  writeVaporField(uniforms, state.field, vaporConstants(state.field));
  writeBoxes(vapor, state);
  writeTable(vapor, state);

  return state;
};
