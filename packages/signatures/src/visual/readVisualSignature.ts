import {
  readRange,
  readSignatureFile,
  type SignatureKind,
} from "../signature/readSignatureFile";
import {
  ENTRY_BYTES,
  type VisualBand,
  VisualSignature,
} from "./VisualSignature";

// The layout `visual-capture` writes
// See crates/visual-signature/src/parse.rs
const KIND: SignatureKind<VisualBand> = {
  // "AVIS"
  magic: 0x53_49_56_41,
  version: 1,
  called: "a visual signature",
  command: "visual-capture",
  tableBytes: 0,
  entryBytes: ENTRY_BYTES,
  readBand: (view, at) => {
    const { name, least, greatest } = readRange(view, at);

    return { name, leastMicrometers: least, greatestMicrometers: greatest };
  },
};

/**
 * Read a `.visual` file of the `visual-capture` command: how an aircraft looks
 * to the eye, from any side and in any light. The entries are read in place,
 * and one is enough for every aircraft of its kind.
 * @param file The file's bytes, as fetched. Leave them as they are afterwards
 * @returns Its states and the lookup
 * @example
 * ```ts
 * import {
 *   readVisualSignature,
 *   visualDetectionRangeMeters,
 *   visualLight,
 * } from "@aeronautic/signatures";
 * import { Vector3 } from "three";
 *
 * const response = await fetch("/jet.visual");
 * const jet = readVisualSignature(await response.arrayBuffer());
 * const up = new Vector3(0, 1, 0);
 * const source = {
 *   state: jet.state("clean"),
 *   light: visualLight({ toSun: new Vector3(1, 1, 0), up }),
 * };
 *
 * // From ahead, in a visibility of 30 km
 * const look = jet.look(source, new Vector3(0, 0, -1));
 * const meters = visualDetectionRangeMeters(look, {
 *   visibilityMeters: 30_000,
 * });
 * ```
 */
export const readVisualSignature = (
  file: ArrayBuffer | ArrayBufferView,
): VisualSignature => new VisualSignature(readSignatureFile(file, KIND));
