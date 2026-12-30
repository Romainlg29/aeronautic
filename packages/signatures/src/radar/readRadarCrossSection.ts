import {
  readRange,
  readSignatureFile,
  type SignatureKind,
} from "../signature/readSignatureFile";
import { type RadarBand, RadarCrossSection } from "./RadarCrossSection";

// The layout `radar-capture` writes
// See crates/radar-cross-section/src/parse.rs
const KIND: SignatureKind<RadarBand> = {
  // "ARCS"
  magic: 0x53_43_52_41,
  version: 1,
  called: "a radar cross-section",
  command: "radar-capture",
  tableBytes: 0,
  entryBytes: 2,
  readBand: (view, at) => {
    const { name, least, greatest } = readRange(view, at);

    return { name, leastGigahertz: least, greatestGigahertz: greatest };
  },
};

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
 * } from "@aeronautic/signatures";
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
): RadarCrossSection => new RadarCrossSection(readSignatureFile(file, KIND));
