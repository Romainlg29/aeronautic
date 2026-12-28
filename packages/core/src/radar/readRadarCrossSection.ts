import { type RadarBand, RadarCrossSection } from "./RadarCrossSection";

// The layout `radar-capture` writes
// See crates/radar-cross-section/src/parse.rs

/** "ARCS", as a little-endian word */
const MAGIC = 0x53_43_52_41;
const VERSION = 1;
const HEADER_BYTES = 16;
const BAND_BYTES = 16;
const BAND_NAME_BYTES = 8;
const STATE_BYTES = 24;
const ENTRY_BYTES = 2;

const refuse = (what: string): never => {
  throw new Error(
    `@aeronautic/core: ${what}. Capture the model again with \`radar-capture\`.`,
  );
};

const viewOf = (file: ArrayBuffer | ArrayBufferView): DataView =>
  file instanceof ArrayBuffer
    ? new DataView(file)
    : new DataView(file.buffer, file.byteOffset, file.byteLength);

const bytesOf = (view: DataView, at: number, length: number) =>
  new Uint8Array(view.buffer, view.byteOffset + at, length);

const readHeader = (view: DataView) => {
  if (view.byteLength < HEADER_BYTES || view.getUint32(0, true) !== MAGIC) {
    refuse("this is not a radar cross-section");
  }

  const version = view.getUint32(4, true);

  if (version !== VERSION) {
    refuse(
      `a radar cross-section of version ${version}, and this reads ${VERSION}`,
    );
  }

  const header = {
    side: view.getUint16(8, true),
    squares: view.getUint8(10),
    bandCount: view.getUint8(11),
    stateCount: view.getUint8(12),
  };
  const { side, squares, bandCount, stateCount } = header;
  const names = bandCount * BAND_BYTES + stateCount * STATE_BYTES;
  const entries = stateCount * bandCount * squares * side * side;
  const isWhole =
    side >= 2 &&
    (squares === 1 || squares === 2) &&
    view.byteLength === HEADER_BYTES + names + entries * ENTRY_BYTES;

  if (!isWhole) refuse("this radar cross-section is damaged");

  return header;
};

const readName = (view: DataView, at: number, length: number): string => {
  const bytes = bytesOf(view, at, length);
  const end = bytes.indexOf(0);

  return new TextDecoder().decode(end < 0 ? bytes : bytes.subarray(0, end));
};

const readBand = (view: DataView, at: number): RadarBand => ({
  name: readName(view, at, BAND_NAME_BYTES),
  leastGigahertz: view.getFloat32(at + BAND_NAME_BYTES, true),
  greatestGigahertz: view.getFloat32(at + BAND_NAME_BYTES + 4, true),
});

/**
 * Read a `.rcs` file of the `radar-capture` command: how large an aircraft
 * looks to a radar, from any side. The entries are read in place, and one is
 * enough for every aircraft of its kind.
 * @param file The file's bytes, as fetched. Leave them as they are afterwards
 * @returns Its bands, its states and the lookup
 * @example
 * ```ts
 * import {
 *   radarDetectionRangeMeters,
 *   readRadarCrossSection,
 * } from "@aeronautic/core";
 * import { Vector3 } from "three";
 *
 * const response = await fetch("/jet.rcs");
 * const jet = readRadarCrossSection(await response.arrayBuffer());
 * const [clean, xBand] = [jet.state("clean"), jet.band("X")];
 *
 * // From the nose, for a radar that finds 1 m² at 20 km
 * const look = jet.look(clean, xBand, new Vector3(0, 0, -1));
 * const meters = radarDetectionRangeMeters(look, 20_000, 1);
 * ```
 */
export const readRadarCrossSection = (
  file: ArrayBuffer | ArrayBufferView,
): RadarCrossSection => {
  const view = viewOf(file);
  const { side, squares, bandCount, stateCount } = readHeader(view);
  const statesAt = HEADER_BYTES + bandCount * BAND_BYTES;
  const entriesAt = statesAt + stateCount * STATE_BYTES;

  return new RadarCrossSection({
    side,
    isSymmetric: squares === 1,
    bands: Array.from({ length: bandCount }, (_unused, band) =>
      readBand(view, HEADER_BYTES + band * BAND_BYTES),
    ),
    states: Array.from({ length: stateCount }, (_unused, state) =>
      readName(view, statesAt + state * STATE_BYTES, STATE_BYTES),
    ),
    entries: bytesOf(view, entriesAt, view.byteLength - entriesAt),
  });
};
