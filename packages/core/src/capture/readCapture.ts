import { Vector3 } from "three";
import { canonicalFrame } from "./canonicalFrame";
import type { CaptureFrame } from "./captureTypes";

// The layout `shape-capture` writes, in words of four bytes
// See docs/design/shape-capture.md

/** "ASHP", as a little-endian word */
const MAGIC = 0x50_48_53_41;
const VERSION = 1;
const WING_STATIONS = 64;
const BODY_STATIONS = 64;
const HEADER_WORDS = 44;
const TABLE_WORDS = 5 * WING_STATIONS + 4 * BODY_STATIONS;
const SECONDARY_KINDS = [null, "canard", "tail"] as const;

/**
 * An aircraft's shape, captured ahead of time by the `shape-capture` command.
 * It fits wherever `@aeronautic/wing-vapor` takes a measured airframe.
 */
export type CapturedShape = {
  /** Which way the airframe faced on the model */
  frame: Required<CaptureFrame>;

  /** The box round the aircraft, in the canonical frame */
  min: [number, number, number];
  max: [number, number, number];

  /** The model file's 32-bit FNV-1a hash, to tell a capture from an older one */
  source: number;

  /** The straight wing and the round body that fit it best */
  airframe: {
    spanMeters: number;
    rootChordMeters: number;
    tipChordMeters: number;
    leadingEdgeSweepRadians: number;
    apexMeters: number;
    wingHeightMeters: number;
    dihedralRadians: number;
    thickness: number;
    rootSpanMeters: number;
    noseMeters: number;
    fuselageLengthMeters: number;
    fuselageRadiusMeters: number;
    fuselageHeightMeters: number;
  };

  /** The wing, station by station from the centreline to the tip */
  shape: {
    semispanMeters: number;
    rootSpanMeters: number;
    leadingMeters: Float32Array;
    chordMeters: Float32Array;
    midMeters: Float32Array;
    thickness: Float32Array;
    loading: Float32Array;
    secondary: {
      kind: "canard" | "tail";
      semispanMeters: number;
      tipLeadingMeters: number;
      tipChordMeters: number;
      tipHeightMeters: number;
      areaSquareMeters: number;
    } | null;
  };

  /** The body, station by station from its nose to its tail */
  body: {
    areaSquareMeters: Float32Array;
    halfWidthMeters: Float32Array;
    bottomMeters: Float32Array;
    topMeters: Float32Array;
  };

  /** Where each engine's exhaust leaves, in the model's own frame */
  engines: [number, number, number][];
};

const wordsOf = (file: ArrayBuffer | ArrayBufferView): DataView => {
  const isBuffer = file instanceof ArrayBuffer;
  const start = isBuffer ? 0 : file.byteOffset;

  // Tables of floats can only be read in place from a multiple of four
  if (isBuffer || start % 4 === 0) {
    return new DataView(isBuffer ? file : file.buffer, start, file.byteLength);
  }

  return new DataView(
    file.buffer.slice(start, start + file.byteLength) as ArrayBuffer,
  );
};

const checkFile = (words: DataView) => {
  const refuse = (what: string): never => {
    throw new Error(
      `@aeronautic/core: ${what}. Capture the model again with \`shape-capture\`.`,
    );
  };
  const count = (word: number) => words.getUint32(word * 4, true);

  if (words.byteLength < HEADER_WORDS * 4 || count(0) !== MAGIC) {
    refuse("this is not a captured shape");
  }

  if (count(1) !== VERSION) {
    refuse(
      `a captured shape of version ${count(1)}, and this reads ${VERSION}`,
    );
  }

  const isWhole =
    count(2) === words.byteLength &&
    count(4) === WING_STATIONS &&
    count(5) === BODY_STATIONS &&
    (HEADER_WORDS + TABLE_WORDS + 3 * count(6)) * 4 === words.byteLength &&
    count(7) < SECONDARY_KINDS.length;

  if (!isWhole) refuse("this captured shape is damaged");
};

const readAirframe = (floats: Float32Array): CapturedShape["airframe"] => ({
  spanMeters: floats[0],
  rootChordMeters: floats[1],
  tipChordMeters: floats[2],
  leadingEdgeSweepRadians: floats[3],
  apexMeters: floats[4],
  wingHeightMeters: floats[5],
  dihedralRadians: floats[6],
  thickness: floats[7],
  rootSpanMeters: floats[8],
  noseMeters: floats[9],
  fuselageLengthMeters: floats[10],
  fuselageRadiusMeters: floats[11],
  fuselageHeightMeters: floats[12],
});

const readSecondary = (
  kind: "canard" | "tail" | null,
  floats: Float32Array,
): CapturedShape["shape"]["secondary"] =>
  kind && {
    kind,
    semispanMeters: floats[0],
    tipLeadingMeters: floats[1],
    tipChordMeters: floats[2],
    tipHeightMeters: floats[3],
    areaSquareMeters: floats[4],
  };

const readEngines = (
  floats: Float32Array,
  frame: CaptureFrame,
): CapturedShape["engines"] => {
  const toModel = canonicalFrame(frame);
  const place = new Vector3();

  return Array.from({ length: floats.length / 3 }, (_unused, engine) =>
    place
      .fromArray(floats, engine * 3)
      .applyMatrix4(toModel)
      .toArray(),
  );
};

/**
 * Read an aircraft's shape that the `shape-capture` command captured, in
 * place of measuring its model on the page. The tables are views of the file,
 * so nothing is copied or worked out.
 * @param file The `.shape` file, as fetched
 * @returns The aircraft's wing, body and engines
 * @example
 * ```tsx
 * import { readCapture } from "@aeronautic/core";
 *
 * const response = await fetch("/jet.shape");
 * const capture = readCapture(await response.arrayBuffer());
 *
 * console.log(capture.airframe.spanMeters, capture.engines);
 * ```
 */
export const readCapture = (
  file: ArrayBuffer | ArrayBufferView,
): CapturedShape => {
  const words = wordsOf(file);

  checkFile(words);

  let word = 8;
  const take = (length: number) => {
    const floats = new Float32Array(
      words.buffer,
      words.byteOffset + word * 4,
      length,
    );

    word += length;

    return floats;
  };
  const takePoint = () => [...take(3)] as [number, number, number];
  const frame = {
    position: takePoint(),
    forward: takePoint(),
    up: takePoint(),
  };
  const [min, max] = [takePoint(), takePoint()];
  const airframe = readAirframe(take(13));
  const secondary = readSecondary(
    SECONDARY_KINDS[words.getUint32(28, true)],
    take(5),
  );
  const [semispanMeters] = take(3);

  return {
    frame,
    min,
    max,
    source: words.getUint32(12, true),
    airframe,
    shape: {
      semispanMeters,
      rootSpanMeters: airframe.rootSpanMeters,
      leadingMeters: take(WING_STATIONS),
      chordMeters: take(WING_STATIONS),
      midMeters: take(WING_STATIONS),
      thickness: take(WING_STATIONS),
      loading: take(WING_STATIONS),
      secondary,
    },
    body: {
      areaSquareMeters: take(BODY_STATIONS),
      halfWidthMeters: take(BODY_STATIONS),
      bottomMeters: take(BODY_STATIONS),
      topMeters: take(BODY_STATIONS),
    },
    engines: readEngines(take(3 * words.getUint32(24, true)), frame),
  };
};
