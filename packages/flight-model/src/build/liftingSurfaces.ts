import type { VaporAirframe } from "@aeronautic/wing-vapor";
import { trapezoidShape, type WingShape } from "@aeronautic/wing-vapor/physics";
import type { AircraftShape } from "../aircraftOptions";
import type { FinShape } from "../measure";
import type { LiftingSurface, Vec3 } from "../types";
import { assumedControls } from "./controlEffects";
import {
  SMALL_STRIPS,
  WING_STRIPS,
  finStrips,
  liftingSurface,
  wingStrips,
  type SurfaceMount,
} from "./surfaces";

type SecondarySurface = NonNullable<WingShape["secondary"]>;

/** Where a surface sits, given what kinds of part move on it */
type Mount = (...kinds: string[]) => SurfaceMount;

/**
 * A straight wing's area.
 * @param airframe The wing
 * @returns Both sides, square metres
 * @internal
 */
export const trapezoidArea = ({
  spanMeters,
  rootChordMeters,
  tipChordMeters,
}: VaporAirframe): number =>
  (spanMeters * (rootChordMeters + tipChordMeters)) / 2;

/**
 * A canard or a tailplane. Its trailing edge is taken as straight across:
 * only its tip is measured.
 */
const secondarySurface = (
  secondary: SecondarySurface,
  airframe: VaporAirframe,
  mount: Mount,
): LiftingSurface => {
  const { semispanMeters, tipChordMeters, areaSquareMeters } = secondary;
  const rootChordMeters = Math.max(
    areaSquareMeters / semispanMeters - tipChordMeters,
    tipChordMeters,
  );
  const small: VaporAirframe = {
    ...airframe,
    spanMeters: semispanMeters * 2,
    rootChordMeters,
    tipChordMeters,
    leadingEdgeSweepRadians: Math.atan(
      (rootChordMeters - tipChordMeters) / semispanMeters,
    ),
    apexMeters: secondary.tipLeadingMeters + tipChordMeters - rootChordMeters,
    wingHeightMeters: secondary.tipHeightMeters,
    dihedralRadians: 0,
    rootSpanMeters: 0,
  };
  const surface = liftingSurface(
    secondary.kind,
    small,
    areaSquareMeters,
    wingStrips(
      trapezoidShape(small),
      SMALL_STRIPS,
      mount("stabilator", "canard", "elevator"),
      0,
    ),
  );

  // Behind an elliptic wing the air comes down at 2 C_L / (π AR)
  return secondary.kind === "tail"
    ? {
        ...surface,
        downwash:
          (2 * trapezoidArea(airframe)) /
          (Math.PI * airframe.spanMeters * airframe.spanMeters),
      }
    : surface;
};

/** The body under a fin mirrors it: twice the span for what it lifts */
const finSurface = (
  fins: FinShape,
  airframe: VaporAirframe,
  mount: Mount,
): LiftingSurface => {
  const mirrored: VaporAirframe = {
    ...airframe,
    spanMeters: fins.heightMeters * 2,
    rootChordMeters: fins.rootChordMeters,
    tipChordMeters: fins.tipChordMeters,
    leadingEdgeSweepRadians: fins.sweepRadians,
  };

  return liftingSurface(
    "fin",
    mirrored,
    (trapezoidArea(mirrored) / 2) * fins.count,
    finStrips(fins, mount("rudder")),
  );
};

/**
 * Everything on an aircraft that lifts, in strips.
 * @param shape What was measured
 * @param airframe Its wing, as a trapezoid
 * @param centre Its centre of mass, in the body's axes
 * @returns The wing, then a canard or a tailplane, then the fins
 * @internal
 */
export const buildSurfaces = (
  shape: AircraftShape,
  airframe: VaporAirframe,
  centre: Vec3,
): LiftingSurface[] => {
  const panels =
    shape.controls.length > 0 ? shape.controls : assumedControls(shape);
  const mount: Mount = (...kinds) => ({
    centre,
    controls: panels.filter((panel) => kinds.includes(panel.kind)),
  });
  const { shape: wing } = shape.wing;
  const surfaces = [
    liftingSurface(
      "wing",
      airframe,
      trapezoidArea(airframe),
      wingStrips(
        wing,
        WING_STRIPS,
        mount("aileron", "flap", "elevon"),
        airframe.dihedralRadians,
      ),
    ),
  ];

  if (wing.secondary) {
    surfaces.push(secondarySurface(wing.secondary, airframe, mount));
  }

  if (shape.fins) surfaces.push(finSurface(shape.fins, airframe, mount));

  return surfaces;
};
