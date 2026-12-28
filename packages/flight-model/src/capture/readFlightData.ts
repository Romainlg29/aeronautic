import type { Vec3 } from "../types";
import { CHANNEL_COUNT } from "./channels";

// The layout `flight-capture` writes
// See docs/design/flight-capture.md

/** "AFLT", as a little-endian word */
const MAGIC = 0x54_4c_46_41;
const VERSION = 1;
const HEADER_BYTES = 12;
const REFERENCE_NUMBERS = 16;
const STEPS = 32_767;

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

  /** What the tables were worked out at, both growing */
  machs: Float32Array;
  anglesOfAttackRadians: Float32Array;

  /** The tables: 27 numbers for each angle of each Mach number */
  rows: Float32Array;
};

const refuse = (what: string): never => {
  throw new Error(
    `@aeronautic/flight-model: ${what}. Capture the model again with \`flight-capture\`.`,
  );
};

const viewOf = (file: ArrayBuffer | ArrayBufferView): DataView =>
  file instanceof ArrayBuffer
    ? new DataView(file)
    : new DataView(file.buffer, file.byteOffset, file.byteLength);

const checkFile = (view: DataView) => {
  if (view.byteLength < HEADER_BYTES || view.getUint32(0, true) !== MAGIC) {
    refuse("this is not a file of `flight-capture`");
  }

  const version = view.getUint32(4, true);

  if (version !== VERSION) {
    refuse(`flight data of version ${version}, and this reads ${VERSION}`);
  }

  const machs = view.getUint16(8, true);
  const angles = view.getUint16(10, true);
  const numbers = REFERENCE_NUMBERS + machs + angles + CHANNEL_COUNT;
  const bytes = HEADER_BYTES + numbers * 4 + machs * angles * CHANNEL_COUNT * 2;

  if (machs < 2 || angles < 2 || view.byteLength !== bytes) {
    refuse("this flight data is damaged");
  }

  return { machs, angles };
};

const readNumbers = (view: DataView, at: number, count: number) => {
  const numbers = new Float32Array(count);

  for (let index = 0; index < count; index++) {
    numbers[index] = view.getFloat32(at + index * 4, true);
  }

  if (!numbers.every((value) => Number.isFinite(value))) {
    refuse("this flight data is damaged");
  }

  return numbers;
};

const isGrowing = (axis: Float32Array): boolean =>
  axis.every((value, index) => index === 0 || value > axis[index - 1]);

/** The file has a channel after the other; a step reads all of one angle's */
const readRows = (view: DataView, at: number, scales: Float32Array) => {
  const count = (view.byteLength - at) / 2 / CHANNEL_COUNT;
  const rows = new Float32Array(count * CHANNEL_COUNT);

  for (let channel = 0; channel < CHANNEL_COUNT; channel++) {
    const start = at + channel * count * 2;
    const step = scales[channel] / STEPS;

    for (let row = 0; row < count; row++) {
      rows[row * CHANNEL_COUNT + channel] =
        view.getInt16(start + row * 2, true) * step;
    }
  }

  return rows;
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
  const { machs, angles } = checkFile(view);
  const axesAt = HEADER_BYTES + REFERENCE_NUMBERS * 4;
  const anglesAt = axesAt + machs * 4;
  const scalesAt = anglesAt + angles * 4;
  const reference = readNumbers(view, HEADER_BYTES, REFERENCE_NUMBERS);
  const scales = readNumbers(view, scalesAt, CHANNEL_COUNT);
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
    machs: readNumbers(view, axesAt, machs),
    anglesOfAttackRadians: readNumbers(view, anglesAt, angles),
    rows: readRows(view, scalesAt + CHANNEL_COUNT * 4, scales),
  };

  if (!isGrowing(data.machs) || !isGrowing(data.anglesOfAttackRadians)) {
    refuse("this flight data is damaged");
  }

  return data;
};
