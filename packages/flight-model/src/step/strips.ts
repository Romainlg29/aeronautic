import {
  MACH_STEP,
  MACH_STEPS,
  STRIP,
  STRIP_STRIDE,
  type Aircraft,
  type LiftingSurface,
} from "../types";
import type { Flow } from "./flow";
import { force, found, moment, settings } from "./loads";

/** A flat plate broadside to the air */
const PLATE_DRAG = 1.17;

// Squares of sines: past the first, 12 degrees, a sharp edge is sucked forward no
// harder, on AGARD-B and the F-16. Past the second, 24, nothing is
const MOST_SUCTION_SQUARE = 0.0432;
const PAST_STALL_SQUARE = 0.16;

/** How far past its stall a surface goes on separating, radians */
const STALL_WIDTH = 0.26;

/**
 * What a surface's lift is made of at one Mach number.
 * @internal
 */
export type LiftSlopes = {
  /** Attached flow's, and the vortices' */
  potential: number;
  vortex: number;
};

/** What every strip of the surface being summed shares */
const sheet = {
  potential: 0,
  vortex: 0,
  suction: 0,

  /** The angle the wing ahead takes off it */
  washed: 0,

  /** Where the lift acts along the chord, as a share of it */
  centre: 0,
  pressure: 0,
  normalSum: 0,
};

/** The air over one strip: its angle, and its pressure over the strip */
const local = { sin: 0, cos: 0, pressure: 0 };

/** What one strip pushes with, and how much of it its controls moved */
const push = { normal: 0, axial: 0, moved: 0 };

/**
 * One table at a Mach number.
 * @param table The table
 * @param mach The Mach number
 * @returns The value between its entries
 * @hot
 * @internal
 */
export const atMach = (table: Float64Array, mach: number): number => {
  const along = Math.min(Math.max(mach / MACH_STEP, 0), MACH_STEPS - 1.001);
  const index = Math.trunc(along);
  const blend = along - index;

  return table[index] * (1 - blend) + table[index + 1] * blend;
};

/**
 * A surface's normal force coefficient at one angle.
 *
 * Attached lift and the vortices' as wing-vapor has them, up to the stall.
 * Past it the attached part comes apart as Kirchhoff's flow does, and what is
 * left goes over to a plate's across the wind.
 * @param surface The surface
 * @param slopes Its lift at this Mach number
 * @param sin The angle's sine, -1 to 1
 * @param cos And its cosine: negative with the air from behind
 * @returns C_N
 * @hot
 * @internal
 */
export const normalForce = (
  surface: Pick<
    LiftingSurface,
    "stallRadians" | "burstRadians" | "burstApexRadians"
  >,
  slopes: LiftSlopes,
  sin: number,
  cos: number,
): number => {
  const steep = Math.abs(sin);
  const alpha = cos > 0 ? Math.asin(Math.min(steep, 1)) : Math.PI / 2;
  const past = Math.min(
    Math.max((alpha - surface.stallRadians) / STALL_WIDTH, 0),
    1,
  );
  const separated = past * past * (3 - 2 * past);
  const attached = 1 - separated;
  const kirchhoff = ((1 + Math.sqrt(attached)) / 2) ** 2;
  // As far forward as `breakdownFraction` of wing-vapor has it
  const burst = Math.sqrt(
    Math.min(
      Math.max(
        (alpha - surface.burstRadians) /
          (surface.burstApexRadians - surface.burstRadians),
        0,
      ),
      1,
    ),
  );
  const whole = 1 - 0.6 * burst;

  return (
    slopes.potential * sin * cos * kirchhoff +
    slopes.vortex * whole * attached * sin * steep +
    // Kirchhoff's wake with the suction measured behind it (Hoerner)
    (PLATE_DRAG * separated * sin) / (0.44 + 0.56 * steep)
  );
};

/**
 * The air past one strip: the aircraft's, less the strip's own motion. So a
 * roll is damped, with no derivative written anywhere.
 * @param surface The surface
 * @param offset Where the strip starts
 * @param flow The air past the aircraft
 * @hot
 */
const readLocal = (surface: LiftingSurface, offset: number, flow: Flow) => {
  const { strips } = surface;
  const x = strips[offset + STRIP.x];
  const y = strips[offset + STRIP.y];
  const z =
    strips[offset + STRIP.z] + sheet.centre * strips[offset + STRIP.chord];
  const right = flow.right - (flow.turnY * z - flow.turnZ * y);
  const up = flow.up - (flow.turnZ * x - flow.turnX * z);
  const aft = flow.aft - (flow.turnX * y - flow.turnY * x);
  const along = Math.max(Math.abs(aft), 1e-3);
  const across =
    right * strips[offset + STRIP.nx] +
    up * strips[offset + STRIP.ny] -
    sheet.washed * along;
  const square = across * across + aft * aft;
  const size = Math.sqrt(square) + 1e-9;

  // A swept wing the air blows at meets it squarer. Half of what simple sweep
  // theory says: the tips and the root undo the rest
  const slip = Math.min(
    Math.max((-right * strips[offset + STRIP.outboard]) / along, -0.5),
    0.5,
  );

  local.pressure =
    sheet.pressure *
    square *
    strips[offset + STRIP.area] *
    (1 + surface.sweepTan * slip);
  local.sin = across / size;
  local.cos = aft / size;
};

/**
 * The angle one strip's controls turn it by.
 * @param strips The strips
 * @param offset Where the strip starts
 * @param fast How supersonic the flow is
 * @returns Radians
 * @hot
 */
const turnedBy = (
  strips: Float64Array,
  offset: number,
  fast: number,
): number => {
  const slow = 1 - fast;

  return (
    (strips[offset + STRIP.pitch] * slow +
      strips[offset + STRIP.pitchFast] * fast) *
      settings.pitch +
    (strips[offset + STRIP.roll] * slow +
      strips[offset + STRIP.rollFast] * fast) *
      settings.roll +
    (strips[offset + STRIP.yaw] * slow +
      strips[offset + STRIP.yawFast] * fast) *
      settings.yaw +
    (strips[offset + STRIP.flap] * slow +
      strips[offset + STRIP.flapFast] * fast) *
      settings.flaps
  );
};

/**
 * The square of the sine that a leading edge's suction goes with. Off a sharp
 * one the flow parts, and past 12 degrees it is sucked no harder.
 * @param surface The surface
 * @param sin The angle's sine
 * @returns The square, none past the stall
 * @hot
 */
const suctionSquare = (surface: LiftingSurface, sin: number): number => {
  const square = sin * sin;

  if (square > PAST_STALL_SQUARE) return 0;

  const over = Math.max(square - MOST_SUCTION_SQUARE, 0);

  return square - surface.edgeParted * over;
};

/**
 * What one strip pushes with, into `push`.
 * @param surface The surface
 * @param turned The angle its controls turn it by
 * @hot
 */
const pushStrip = (surface: LiftingSurface, turned: number) => {
  const { sin, cos, pressure } = local;
  const base = normalForce(surface, sheet, sin, cos);

  push.normal = base * pressure;
  push.axial = -sheet.suction * suctionSquare(surface, sin) * pressure;
  push.moved = 0;

  if (turned === 0) return;

  const turnSin = Math.sin(turned);
  const turnCos = Math.cos(turned);
  const deflected = normalForce(
    surface,
    sheet,
    sin * turnCos + cos * turnSin,
    cos * turnCos - sin * turnSin,
  );

  push.moved = (deflected - base) * pressure;
  push.normal += push.moved;

  // The deflected part leans its own lift back
  push.axial += Math.abs(push.moved * turnSin);
};

/**
 * Add one strip's push, and what it turns.
 * @param strips The strips
 * @param offset Where the strip starts
 * @param fast How supersonic the flow is
 * @hot
 */
const addStrip = (strips: Float64Array, offset: number, fast: number) => {
  const chord = strips[offset + STRIP.chord];
  const x = strips[offset + STRIP.x];
  const y = strips[offset + STRIP.y];
  const z = strips[offset + STRIP.z] + sheet.centre * chord;
  const right = push.normal * strips[offset + STRIP.nx];
  const up = push.normal * strips[offset + STRIP.ny];

  // The control's own lift acts further back than the wing's
  const lever =
    push.moved *
    chord *
    (0.5 + (strips[offset + STRIP.controlAt] - 0.5) * fast - sheet.centre);

  force[0] += right;
  force[1] += up;
  force[2] += push.axial;
  moment[0] += y * push.axial - z * up - lever * strips[offset + STRIP.ny];
  moment[1] += z * right - x * push.axial + lever * strips[offset + STRIP.nx];
  moment[2] += x * up - y * right;
  sheet.normalSum += push.normal;
};

/**
 * Add every surface's lift, strip by strip, each in the air it meets.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @hot
 * @internal
 */
export const addSurfaces = (aircraft: Aircraft, flow: Flow) => {
  const { fast, mach, airspeedMetersPerSecond: speed } = flow;
  const half = flow.densityKilogramsPerCubicMeter / 2;
  let wingLift = 0;
  let slope = 0;

  // A quarter of the chord back, half past Mach one
  sheet.centre = 0.25 + 0.22 * fast;

  for (const surface of aircraft.surfaces) {
    const { strips, areaSquareMeters, kind } = surface;

    sheet.potential = atMach(surface.potential, mach);
    sheet.vortex = atMach(surface.vortex, mach);
    sheet.suction = atMach(surface.suction, mach);
    sheet.washed = surface.downwash * wingLift;
    sheet.pressure = half * areaSquareMeters;
    sheet.normalSum = 0;

    if (kind !== "fin") slope += sheet.potential * areaSquareMeters;

    for (let offset = 0; offset < strips.length; offset += STRIP_STRIDE) {
      readLocal(surface, offset, flow);
      pushStrip(surface, turnedBy(strips, offset, fast));
      addStrip(strips, offset, fast);
    }

    if (kind === "wing") {
      const whole = half * speed * speed * areaSquareMeters;

      wingLift = whole > 1 ? sheet.normalSum / whole : 0;
    }
  }

  found.slope = half * speed * speed * slope;
};
