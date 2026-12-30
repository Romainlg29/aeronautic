import {
  readRange,
  readSignatureFile,
  type SignatureKind,
} from "../signature/readSignatureFile";
import {
  type InfraredBand,
  InfraredSignature,
  RADIANCES,
} from "./InfraredSignature";

const NUMBER_BYTES = 4;

// The layout `infrared-capture` writes
// See crates/infrared-signature/src/parse.rs
const KIND: SignatureKind<InfraredBand> = {
  // "AIRS"
  magic: 0x53_52_49_41,
  version: 1,
  called: "an infrared signature",
  command: "infrared-capture",
  tableBytes: RADIANCES * NUMBER_BYTES,
  entryBytes: 4,
  readBand: (view, at) => {
    const { name, least, greatest } = readRange(view, at);

    return { name, leastMicrometers: least, greatestMicrometers: greatest };
  },
};

/**
 * Read a `.infrared` file of the `infrared-capture` command: how brightly an
 * aircraft shines in the infrared, from any side. The entries are read in
 * place, and one is enough for every aircraft of its kind.
 * @param file The file's bytes, as fetched. Leave them as they are afterwards
 * @returns Its bands, its states and the lookup
 * @example
 * ```ts
 * import { Flight } from "@aeronautic/core";
 * import {
 *   infraredDetectionRangeMeters,
 *   infraredHeat,
 *   readInfraredSignature,
 * } from "@aeronautic/signatures";
 * import { Vector3 } from "three";
 *
 * const response = await fetch("/jet.infrared");
 * const jet = readInfraredSignature(await response.arrayBuffer());
 * const flight = new Flight();
 * const source = {
 *   state: jet.state("clean"),
 *   band: jet.band("MWIR"),
 *   heat: infraredHeat(flight.values),
 * };
 *
 * // From behind, for a seeker that finds 100 W/sr at 5 km
 * const look = jet.look(source, new Vector3(0, 0, 1));
 * const meters = infraredDetectionRangeMeters(
 *   look.wattsPerSteradian,
 *   5_000,
 *   100,
 * );
 * ```
 */
export const readInfraredSignature = (
  file: ArrayBuffer | ArrayBufferView,
): InfraredSignature => {
  const { tables, ...contents } = readSignatureFile(file, KIND);

  // Copied, as they may lie anywhere and in the other order than this machine's
  const radiances = Float32Array.from(
    { length: tables.byteLength / NUMBER_BYTES },
    (_unused, at) => tables.getFloat32(at * NUMBER_BYTES, true),
  );

  return new InfraredSignature({ ...contents, radiances });
};
