import type { AirflowPart } from "@aeronautic/core";
import type { Vec3 } from "../types";
import { type CapturedAddition, GEAR } from "./additions";
import { CHANNEL_COUNT } from "./channels";
import { readAirflow } from "./readAirflow";
import { type CapturedBoom, readBoom } from "./readBoom";
import { type FlightLiftSpread, readLiftSpread } from "./readLiftSpread";
import { readNumbers, STEPS } from "./readNumbers";
import { refuse, refuseDamaged } from "./refuse";
import { readSections } from "./readSections";

// The layout `flight-capture` writes
// See docs/design/flight-capture.md

/** "AFLT", as a little-endian word */
const MAGIC = 0x54_4c_46_41;

/** What each version that this reads has; what it lacks is 0 */
const LAYOUTS = new Map([
  [1, { headerBytes: 12, numbers: 16, channels: 27, hasAdditions: false }],
  [2, { headerBytes: 14, numbers: 17, channels: 33, hasAdditions: true }],
  [3, { headerBytes: 14, numbers: 17, channels: 33, hasAdditions: true }],
]);

/** An addition's numbers before its drags */
const ADDITION_NUMBERS = 11;

/**
 * How an aircraft flies, worked out from its model ahead of time by the
 * `flight-capture` command. `buildAircraft` takes it in place of a shape.
 */
export type FlightData = {
  wingAreaSquareMeters: number;
  spanMeters: number;

  /** The wing's mean aerodynamic chord */
  chordMeters: number;
  lengthMeters: number;

  /**
   * What its turns are about, from the model's origin: right, up and aft of
   * it, metres
   */
  centreOfMassMeters: Vec3;

  /** What turning it takes for each kilogram: pitch, yaw and roll, m² */
  inertiaSquareMeters: Vec3;

  wettedAreaSquareMeters: number;

  /** The drag of the air brakes and of the gear, all the way out */
  airbrakeDragSquareMeters: number;
  gearDragSquareMeters: number;

  /** What the wind meets from the side, and how far aft of the mass */
  crossflowSquareMeters: number;
  crossflowAtMeters: number;

  /** Where it starts to stall */
  stallRadians: number;

  /** How far its leading-edge flaps go down, along the wind, or 0 for none */
  leadingEdgeFlapRadians: number;

  /** What the tables were worked out at, both growing */
  machs: Float32Array;
  anglesOfAttackRadians: Float32Array;

  /** The tables: 33 numbers for each angle of each Mach number */
  rows: Float32Array;

  /** Its gear, if that was measured: `gearDragSquareMeters` is then its */
  gear: CapturedAddition | null;

  /** What `carry` takes the names of: stores, pylons, open bays */
  additions: readonly CapturedAddition[];

  /** Where its lift is, or null in a file from before that was saved */
  liftSpread: FlightLiftSpread | null;

  /**
   * What its sonic boom is worked out from, for `<EngineSoundBoom shape={…}>`
   * of `@aeronautic/engine-sound`. Files before version 3 have none
   */
  boom: CapturedBoom | null;

  /**
   * What the wind makes noise on, for `<EngineSoundAirflow shape={…}>` of
   * `@aeronautic/engine-sound`: the wing, the flaps, the gear, the open bays.
   * null in a file from before that was measured
   */
  airflow: readonly AirflowPart[] | null;
};

const viewOf = (file: ArrayBuffer | ArrayBufferView): DataView =>
  file instanceof ArrayBuffer
    ? new DataView(file)
    : new DataView(file.buffer, file.byteOffset, file.byteLength);

const checkFile = (view: DataView) => {
  if (view.byteLength < 8 || view.getUint32(0, true) !== MAGIC) {
    refuse("this is not a file of `flight-capture`");
  }

  const version = view.getUint32(4, true);
  const layout =
    LAYOUTS.get(version) ??
    refuse(
      `flight data of version ${version}, and this reads 1 to ${LAYOUTS.size}`,
    );
  const { headerBytes, numbers, channels, hasAdditions } = layout;

  if (view.byteLength < headerBytes) refuseDamaged();

  const machs = view.getUint16(8, true);
  const angles = view.getUint16(10, true);
  const rowsAt = headerBytes + (numbers + machs + angles + channels) * 4;
  const endsAt = rowsAt + machs * angles * channels * 2;

  if (machs < 2 || angles < 2 || view.byteLength < endsAt) {
    refuseDamaged();
  }

  const additions = hasAdditions ? view.getUint16(12, true) : 0;

  const hasSections = version > 2;

  return { ...layout, machs, angles, additions, rowsAt, endsAt, hasSections };
};

const isGrowing = (axis: Float32Array): boolean =>
  axis.every((value, index) => index === 0 || value > axis[index - 1]);

/** The file has a channel after the other; a step reads all of one angle's */
const readRows = (
  view: DataView,
  at: number,
  count: number,
  scales: Float32Array,
) => {
  const rows = new Float32Array(count * CHANNEL_COUNT);

  for (let channel = 0; channel < scales.length; channel++) {
    const start = at + channel * count * 2;
    const step = scales[channel] / STEPS;

    for (let row = 0; row < count; row++) {
      rows[row * CHANNEL_COUNT + channel] =
        view.getInt16(start + row * 2, true) * step;
    }
  }

  return rows;
};

/** One after the other, and where the last ends */
const readAdditions = (
  view: DataView,
  from: number,
  count: number,
  machs: number,
): { additions: CapturedAddition[]; endsAt: number } => {
  const decoder = new TextDecoder();
  let at = from;

  const take = (bytes: number) => {
    const taken = at;

    at += bytes;
    if (at > view.byteLength) refuseDamaged();

    return taken;
  };

  const additions = Array.from({ length: count }, () => {
    const length = view.getUint16(take(2), true);
    const name = decoder.decode(
      new Uint8Array(view.buffer, view.byteOffset + take(length), length),
    );
    const places = readNumbers(
      view,
      take(ADDITION_NUMBERS * 4),
      ADDITION_NUMBERS,
    );

    return {
      name,
      dragSquareMeters: readNumbers(view, take(machs * 4), machs),
      dragAtMeters: [places[0], places[1], places[2]] as const,
      sideSquareMeters: places[3],
      sideAtMeters: [places[4], places[5], places[6]] as const,
      upSquareMeters: places[7],
      upAtMeters: [places[8], places[9], places[10]] as const,
      massKilograms: 0,
      massAtMeters: [0, 0, 0] as const,
    };
  });

  return { additions, endsAt: at };
};

/** What each addition weighs and where that is, if the capture was told */
const withMasses = (
  additions: CapturedAddition[],
  view: DataView | undefined,
): CapturedAddition[] => {
  if (!view) return additions;
  if (view.byteLength !== additions.length * 16) refuseDamaged();

  return additions.map((addition, index) => {
    const [mass, right, up, aft] = readNumbers(view, index * 16, 4);

    if (mass < 0) refuseDamaged();

    return {
      ...addition,
      massKilograms: mass,
      massAtMeters: [right, up, aft],
    };
  });
};

/**
 * Read a file of the `flight-capture` command. It takes well under a
 * millisecond, and one is enough for every aircraft of its kind.
 * @param file The file's bytes
 * @returns What it holds, for `buildAircraft`
 * @example
 * ```ts
 * import { buildAircraft, readFlightData } from "@aeronautic/flight-model";
 *
 * export const loadJet = async (url: string) => {
 *   const response = await fetch(url);
 *   const data = readFlightData(await response.arrayBuffer());
 *
 *   return buildAircraft(data, { massKilograms: 12_000 });
 * };
 * ```
 */
export const readFlightData = (
  file: ArrayBuffer | ArrayBufferView,
): FlightData => {
  const view = viewOf(file);
  const layout = checkFile(view);
  const { headerBytes, machs, angles, channels, rowsAt, endsAt } = layout;
  const axesAt = headerBytes + layout.numbers * 4;
  const anglesAt = axesAt + machs * 4;
  const reference = readNumbers(view, headerBytes, layout.numbers);
  const scales = readNumbers(view, anglesAt + angles * 4, channels);
  const added = readAdditions(view, endsAt, layout.additions, machs);

  if (!layout.hasSections && added.endsAt !== view.byteLength) refuseDamaged();

  const sections = readSections(view, added.endsAt);
  const lift = sections.get("LIFT");
  const additions = withMasses(added.additions, sections.get("MASS"));

  const data: FlightData = {
    wingAreaSquareMeters: reference[0],
    spanMeters: reference[1],
    chordMeters: reference[2],
    lengthMeters: reference[3],
    centreOfMassMeters: [reference[4], reference[5], reference[6]],
    inertiaSquareMeters: [reference[7], reference[8], reference[9]],
    wettedAreaSquareMeters: reference[10],
    airbrakeDragSquareMeters: reference[11],
    gearDragSquareMeters: reference[12],
    crossflowSquareMeters: reference[13],
    crossflowAtMeters: reference[14],
    stallRadians: reference[15],
    leadingEdgeFlapRadians: reference[16] ?? 0,
    machs: readNumbers(view, axesAt, machs),
    anglesOfAttackRadians: readNumbers(view, anglesAt, angles),
    rows: readRows(view, rowsAt, machs * angles, scales),
    gear: additions.find(({ name }) => name === GEAR) ?? null,
    additions: additions.filter(({ name }) => name !== GEAR),
    liftSpread: lift ? readLiftSpread(lift, machs, angles) : null,
    boom: readBoom(sections.get("BOOM")),
    airflow: readAirflow(
      sections.get("FLOW"),
      additions.map(({ name }) => name),
    ),
  };

  if (!isGrowing(data.machs) || !isGrowing(data.anglesOfAttackRadians)) {
    refuseDamaged();
  }

  return data;
};
