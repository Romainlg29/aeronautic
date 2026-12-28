import {
  STANDARD_GRAVITY,
  wake,
  wakeDescent,
  type Wake,
} from "@aeronautic/core";
import { Vector3 } from "three";
import type { Countermeasures } from "./Countermeasures";
import { scratchMatrix } from "./scratch";

// The air the aircraft leaves turning behind it, which carries what it drops
// See docs/design/countermeasures.md, "Carried by the wake"

/** How often a section is left: at 9 g and 250 m/s, 12 m of a 700 m turn */
const SECTION_SECONDS = 0.05;

/**
 * A vortex's core as a share of the span: its radius of fastest flow, as
 * measured behind five aircraft (Delisi et al., AIAA 2003-3811).
 */
const CORE_PER_SPAN = 0.01;

/** A Lamb–Oseen vortex is fastest at the root of this, in its own radius */
const LAMB_OSEEN = 1.25643;

/** The longest step anything is carried in, seconds */
const MAX_STEP_SECONDS = 1 / 30;

/** The share of its first strength a broken wake is forgotten below */
const SPENT = 1e-3;

/**
 * The wake where the aircraft was at one moment, across its path.
 * @internal
 */
export type WakeSection = {
  /** Midway between the two vortices as left, in world axes less the drift */
  origin: Vector3;

  /** The way the aircraft flew, its lift's, and along its wing */
  forward: Vector3;
  up: Vector3;
  span: Vector3;

  wake: Wake;

  /** The square of a vortex's own radius, m² */
  coreSquareMeters: number;

  /** When the aircraft was there, on the clock, seconds */
  bornSeconds: number;

  /** The one left after it */
  next: WakeSection | null;
};

/** How long something is carried, and how wide it is. @internal */
export type Carriage = {
  /** How old the wake is as the step starts */
  ageSeconds: number;
  deltaSeconds: number;

  /** The σ of what is carried: it feels the air over all its width */
  sigmaMeters: number;
};

/** How far the air has gone in a step, up and along the span */
const moved = { up: 0, along: 0 };

const offset = new Vector3();

/**
 * The lift an aircraft's wake carries, in g. A wing throws down at most the air
 * of the circle its span draws, at its own speed: nothing once it hovers.
 */
const carriedLoad = (countermeasures: Countermeasures): number => {
  const { massKilograms, spanMeters } = countermeasures._airframe;
  const { airspeedMetersPerSecond, loadFactor } = countermeasures._flight;
  const most =
    (countermeasures._densityKilogramsPerCubicMeter *
      airspeedMetersPerSecond ** 2 *
      Math.PI *
      spanMeters ** 2) /
    (4 * Math.max(massKilograms, 1e-6) * STANDARD_GRAVITY);

  return Math.min(Math.max(loadFactor, -most), most);
};

const createSection = (countermeasures: Countermeasures): WakeSection => {
  const { massKilograms, spanMeters } = countermeasures._airframe;
  const forward = countermeasures._velocity.clone().normalize();

  scratchMatrix.multiplyMatrices(
    countermeasures.group.matrixWorld,
    countermeasures._frame,
  );

  const up = new Vector3(0, 1, 0).transformDirection(scratchMatrix);

  up.addScaledVector(forward, -up.dot(forward)).normalize();

  return {
    origin: countermeasures._drift.clone().negate(),
    forward,
    up,
    span: new Vector3().crossVectors(forward, up),
    wake: wake(
      {
        massKilograms,
        spanMeters,
        loadFactor: carriedLoad(countermeasures),
        airspeedMetersPerSecond:
          countermeasures._flight.airspeedMetersPerSecond,
      },
      {
        densityKilogramsPerCubicMeter:
          countermeasures._densityKilogramsPerCubicMeter,
        buoyancyRadiansPerSecond: countermeasures._buoyancyRadiansPerSecond,
        dissipationSquareMetersPerCubicSecond:
          countermeasures._air.turbulenceSquareMetersPerCubicSecond,
      },
    ),
    coreSquareMeters: (CORE_PER_SPAN * spanMeters) ** 2 / LAMB_OSEEN,
    bornSeconds: countermeasures._timer.timeSeconds,
    next: null,
  };
};

/**
 * Leave the wake where the aircraft is now, while there is anything for it to
 * carry. What it carries holds on to its section: the rest are let go.
 * @param countermeasures Whose it is
 * @internal
 */
export const leaveWake = (countermeasures: Countermeasures) => {
  const last = countermeasures._wake;
  const isIdle =
    countermeasures._queue.length === 0 &&
    countermeasures._smoke.length === 0 &&
    countermeasures._clouds.length === 0;

  if (isIdle) return;

  const { timeSeconds } = countermeasures._timer;

  if (last && timeSeconds - last.bornSeconds < SECTION_SECONDS) return;

  const section = createSection(countermeasures);

  if (last) last.next = section;

  countermeasures._wake = section;
};

/**
 * The last section behind something that flies along the wake.
 * @param from The one it was last at
 * @param at Where it is, in world axes less the drift
 * @returns The section there
 * @hot
 * @internal
 */
export const sectionAt = (from: WakeSection, at: Vector3): WakeSection => {
  let section = from;

  while (
    section.next &&
    offset.subVectors(at, section.next.origin).dot(section.next.forward) >= 0
  ) {
    section = section.next;
  }

  return section;
};

/**
 * How strong a wake still is, as a share of what it was: sinking, it loses to
 * its buoyancy what its descent does, and once linked it dies in its own time.
 * @hot
 */
const strengthAt = (left: Wake, ageSeconds: number): number => {
  const swung = left.buoyancyRadiansPerSecond * ageSeconds;

  if (swung >= Math.PI / 2) return 0;

  const brokenSeconds = Math.max(ageSeconds - left.lifetimeSeconds, 0);
  const ownPerSecond =
    Math.abs(left.descentMetersPerSecond) / left.spacingMeters;

  return Math.cos(swung) * Math.exp(-brokenSeconds * ownPerSecond);
};

/**
 * Turn a point round one vortex, by as much as it turns the air there, added
 * to `moved`. A turn, not a push: however long the step, nothing is flung out.
 * @param up The point from the vortex, up
 * @param along The point from it, along the span
 * @param turnSquareMeters Γ dt / 2π, positive where it turns the span down
 * @param spreadSquareMeters The square of its radius, widened by what it turns
 * @hot
 */
const turnRound = (
  up: number,
  along: number,
  turnSquareMeters: number,
  spreadSquareMeters: number,
) => {
  const squareMeters = Math.max(up * up + along * along, 1e-9);
  const angle =
    (-turnSquareMeters * Math.expm1(-squareMeters / spreadSquareMeters)) /
    squareMeters;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);

  moved.up += up * (cosine - 1) + along * sine;
  moved.along += along * (cosine - 1) - up * sine;
};

/**
 * Carry something in a section's air: round its two vortices, and down with
 * them. A Gaussian moves as the mean of the air over it, which is a vortex's
 * own flow with its core widened by the Gaussian.
 * @param section The wake where it is
 * @param at Where it is, in world axes less the drift: moved
 * @param carriage How long, and how wide it is
 * @hot
 * @internal
 */
export const carry = (
  section: WakeSection,
  at: Vector3,
  carriage: Carriage,
) => {
  const { wake: left, up, span } = section;
  const half = left.spacingMeters / 2;
  const turning =
    (Math.sign(left.descentMetersPerSecond) *
      left.circulationSquareMetersPerSecond) /
    (2 * Math.PI);

  if (turning === 0 || carriage.deltaSeconds <= 0) return;

  const steps = Math.ceil(carriage.deltaSeconds / MAX_STEP_SECONDS);
  const step = carriage.deltaSeconds / steps;
  const spread =
    section.coreSquareMeters + 2 * carriage.sigmaMeters * carriage.sigmaMeters;

  for (let index = 0; index < steps; index++) {
    const age = carriage.ageSeconds + index * step;
    const strength = strengthAt(left, age);

    if (strength < SPENT) return;

    offset.subVectors(at, section.origin);

    const above = offset.dot(up) + wakeDescent(left, age);
    const along = offset.dot(span);
    const turn = turning * strength * step;

    moved.up = 0;
    moved.along = 0;
    turnRound(above, along - half, turn, spread);
    turnRound(above, along + half, -turn, spread);
    at.addScaledVector(up, moved.up).addScaledVector(span, moved.along);
  }
};
