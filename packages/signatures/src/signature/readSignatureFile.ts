import type { SignatureContents } from "./SignatureSquare";

// The layout the capture commands write: a header, bands, states, tables that a
// kind of file may have for each band, and the entries

const HEADER_BYTES = 16;
const BAND_BYTES = 16;
const RANGE_NAME_BYTES = 8;
const STATE_BYTES = 24;

/** What tells one kind of file from another. */
export type SignatureKind<Band> = {
  /** Its first four bytes, as a little-endian word */
  magic: number;
  version: number;
  /** What it is, in an error: `a radar cross-section` */
  called: string;
  /** The command that writes it */
  command: string;
  /** Bytes to a band's table, and to an entry */
  tableBytes: number;
  entryBytes: number;
  /** Reads the 16 bytes of a band, or of what the file has instead */
  readBand: (view: DataView, at: number) => Band;
};

/** What was in it, and each band's table one after the other. */
export type SignatureFile<Band> = SignatureContents<Band> & {
  tables: DataView;
};

const viewOf = (file: ArrayBuffer | ArrayBufferView): DataView =>
  file instanceof ArrayBuffer
    ? new DataView(file)
    : new DataView(file.buffer, file.byteOffset, file.byteLength);

const readHeader = <Band>(view: DataView, kind: SignatureKind<Band>) => {
  const { called, command, magic, version } = kind;
  const refuse = (what: string): never => {
    throw new Error(
      `@aeronautic/signatures: ${what}. Capture the model again with \`${command}\`.`,
    );
  };

  if (view.byteLength < HEADER_BYTES || view.getUint32(0, true) !== magic) {
    refuse(`this is not ${called}`);
  }

  const written = view.getUint32(4, true);

  if (written !== version) {
    refuse(`${called} of version ${written}, and this reads ${version}`);
  }

  const side = view.getUint16(8, true);
  const [squares, bandCount, stateCount] = [10, 11, 12].map((at) =>
    view.getUint8(at),
  );
  const statesAt = HEADER_BYTES + bandCount * BAND_BYTES;
  const tablesAt = statesAt + stateCount * STATE_BYTES;
  const entriesAt = tablesAt + bandCount * kind.tableBytes;
  const entries = stateCount * bandCount * squares * side * side;
  const isWhole =
    side >= 2 &&
    (squares === 1 || squares === 2) &&
    view.byteLength === entriesAt + entries * kind.entryBytes;

  if (!isWhole) refuse(`${called} that is damaged`);

  return {
    side,
    squares,
    bandCount,
    stateCount,
    statesAt,
    tablesAt,
    entriesAt,
  };
};

/**
 * Reads a name that zeros fill up to its length.
 * @internal
 */
export const readName = (
  view: DataView,
  at: number,
  length: number,
): string => {
  const bytes = new Uint8Array(view.buffer, view.byteOffset + at, length);
  const end = bytes.indexOf(0);

  return new TextDecoder().decode(end < 0 ? bytes : bytes.subarray(0, end));
};

/**
 * Reads a band's name, and the two ends of what it covers.
 * @internal
 */
export const readRange = (view: DataView, at: number) => ({
  name: readName(view, at, RANGE_NAME_BYTES),
  least: view.getFloat32(at + RANGE_NAME_BYTES, true),
  greatest: view.getFloat32(at + RANGE_NAME_BYTES + 4, true),
});

/**
 * Reads a file of one kind, and leaves its entries where they are.
 * @internal
 */
export const readSignatureFile = <Band>(
  file: ArrayBuffer | ArrayBufferView,
  kind: SignatureKind<Band>,
): SignatureFile<Band> => {
  const view = viewOf(file);
  const header = readHeader(view, kind);
  const { bandCount, stateCount, statesAt, tablesAt, entriesAt } = header;

  return {
    side: header.side,
    isSymmetric: header.squares === 1,
    bands: Array.from({ length: bandCount }, (_unused, band) =>
      kind.readBand(view, HEADER_BYTES + band * BAND_BYTES),
    ),
    states: Array.from({ length: stateCount }, (_unused, state) =>
      readName(view, statesAt + state * STATE_BYTES, STATE_BYTES),
    ),
    tables: new DataView(
      view.buffer,
      view.byteOffset + tablesAt,
      entriesAt - tablesAt,
    ),
    entries: new Uint8Array(
      view.buffer,
      view.byteOffset + entriesAt,
      view.byteLength - entriesAt,
    ),
  };
};
