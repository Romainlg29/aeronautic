import {
  readName,
  readSignatureFile,
  type SignatureKind,
} from "../signature/readSignatureFile";
import { BlindSpots } from "./BlindSpots";

const SENSOR_NAME_BYTES = 16;
const NUMBER_BYTES = 4;
const PLACE_BYTES = 3 * NUMBER_BYTES;

// The layout `blind-spot-capture` writes: sensors where others have bands
// See crates/blind-spots/src/parse.rs
const KIND: SignatureKind<string> = {
  // "ABLD"
  magic: 0x44_4c_42_41,
  version: 1,
  called: "a file of blind spots",
  command: "blind-spot-capture",
  tableBytes: PLACE_BYTES,
  entryBytes: 0.5,
  readBand: (view, at) => readName(view, at, SENSOR_NAME_BYTES),
};

/** From meters aft, up and left to the aircraft's own frame. */
const readPlace = (places: DataView, sensor: number) => {
  const at = sensor * PLACE_BYTES;

  return {
    x: 0 - places.getFloat32(at + 2 * NUMBER_BYTES, true),
    y: places.getFloat32(at + NUMBER_BYTES, true),
    z: places.getFloat32(at, true),
  };
};

/**
 * Read a `.blind` file of the `blind-spot-capture` command: what an aircraft's
 * own airframe hides from its pilot, its radar or its missile warning. The
 * entries are read in place, and one is enough for every aircraft of its kind.
 * @param file The file's bytes, as fetched. Leave them as they are afterwards
 * @returns Its sensors, its states and the lookup
 * @example
 * ```ts
 * import { readBlindSpots } from "@aeronautic/signatures";
 * import { Vector3 } from "three";
 *
 * const response = await fetch("/jet.blind");
 * const jet = readBlindSpots(await response.arrayBuffer());
 * const [clean, pilot] = [jet.state("clean"), jet.sensor("pilot")];
 *
 * // Behind and below
 * const isSeen = jet.sees(clean, pilot, new Vector3(0, -1, 2));
 * ```
 */
export const readBlindSpots = (
  file: ArrayBuffer | ArrayBufferView,
): BlindSpots => {
  const { bands, tables, ...contents } = readSignatureFile(file, KIND);

  return new BlindSpots({
    ...contents,
    sensors: bands.map((name, sensor) => ({
      name,
      placeMeters: readPlace(tables, sensor),
    })),
  });
};
