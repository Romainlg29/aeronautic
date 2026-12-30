import { HitMap } from "./HitMap";
import type { HitMapContents } from "./hitMapTypes";

// The layout `hit-map-capture` writes. See crates/hit-map/src/parse.rs

/** "AHIT", as a little-endian word */
const MAGIC = 0x54_49_48_41;
const VERSION = 1;
const HEADER_BYTES = 44;
const NAME_BYTES = 24;
const BRICK_WORDS = 3;

const refuse = (what: string): never => {
  throw new Error(
    `@aeronautic/damage: ${what}. Capture the model again with \`hit-map-capture\`.`,
  );
};

const viewOf = (file: ArrayBuffer | ArrayBufferView): DataView => {
  const bytes = ArrayBuffer.isView(file)
    ? new Uint8Array(file.buffer, file.byteOffset, file.byteLength)
    : new Uint8Array(file);

  // Words can only be read in place from a multiple of four
  const { buffer, byteLength, byteOffset } =
    bytes.byteOffset % 4 === 0 ? bytes : bytes.slice();

  return new DataView(buffer, byteOffset, byteLength);
};

const readNames = (view: DataView, at: number, count: number): string[] =>
  Array.from({ length: count }, (_unused, index) => {
    const start = view.byteOffset + at + index * NAME_BYTES;
    const bytes = new Uint8Array(view.buffer, start, NAME_BYTES);
    const end = bytes.indexOf(0);

    return new TextDecoder().decode(end < 0 ? bytes : bytes.subarray(0, end));
  });

const readTables = (view: DataView) => {
  const size = [28, 30, 32].map((at) => view.getUint16(at, true));
  const [parts, states] = [view.getUint8(34), view.getUint8(35)];
  const [bricks, cells] = [view.getUint32(36, true), view.getUint32(40, true)];
  const places = states * size[0] * size[1] * size[2];
  const bricksAt = HEADER_BYTES + (parts + states) * NAME_BYTES;
  const gridsAt = bricksAt + bricks * BRICK_WORDS * 4;
  const cellsAt = gridsAt + places * 2;

  if (
    view.getUint32(8, true) !== view.byteLength ||
    cellsAt + cells !== view.byteLength
  ) {
    refuse("this hit map is damaged");
  }

  const { buffer, byteOffset } = view;

  return {
    size: size as [number, number, number],
    parts: readNames(view, HEADER_BYTES, parts),
    states: readNames(view, HEADER_BYTES + parts * NAME_BYTES, states),
    bricks: new Uint32Array(
      buffer,
      byteOffset + bricksAt,
      bricks * BRICK_WORDS,
    ),
    grids: new Uint16Array(buffer, byteOffset + gridsAt, places),
    cells: new Uint8Array(buffer, byteOffset + cellsAt, cells),
  };
};

/**
 * Read a `.hitmap` file of the `hit-map-capture` command: which part of an
 * aircraft a round or a fragment reaches, from any place and in any direction.
 * It is read in place, and one is enough for every aircraft of its kind.
 * @param file The file's bytes, as fetched. Leave them as they are afterwards
 * @returns Its parts, its states and the lookups
 * @example
 * ```ts
 * import { readHitMap } from "@aeronautic/damage";
 * import { Vector3 } from "three";
 *
 * const response = await fetch("/jet.hitmap");
 * const jet = readHitMap(await response.arrayBuffer());
 * const shot = { state: jet.state("clean") };
 *
 * // From above, in the model's own frame
 * const hit = jet.trace(shot, new Vector3(3, 9, 2), new Vector3(3, -9, 2));
 *
 * console.log(hit && jet.parts[hit.part]); // "right wing"
 * ```
 */
export const readHitMap = (file: ArrayBuffer | ArrayBufferView): HitMap => {
  const view = viewOf(file);

  if (view.byteLength < HEADER_BYTES || view.getUint32(0, true) !== MAGIC) {
    refuse("this is not a hit map");
  }

  const version = view.getUint32(4, true);

  if (version !== VERSION) {
    refuse(`a hit map of version ${version}, and this reads ${VERSION}`);
  }

  const contents: HitMapContents = {
    cellMeters: view.getFloat32(12, true),
    least: [16, 20, 24].map((at) => view.getFloat32(at, true)) as [
      number,
      number,
      number,
    ],
    ...readTables(view),
  };

  return new HitMap(contents);
};
