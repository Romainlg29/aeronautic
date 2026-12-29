import { refuseDamaged } from "./refuse";

/** A tag of four letters, then how many bytes follow */
const HEADER_BYTES = 8;

/**
 * What a file holds after its additions, since version 3: sections that each
 * say what they are and how long, so that one this does not know is skipped.
 * @param view The file
 * @param from Where the first starts
 * @returns What each holds, by its tag
 * @internal
 */
export const readSections = (
  view: DataView,
  from: number,
): Map<string, DataView> => {
  const sections = new Map<string, DataView>();
  let at = from;

  while (at < view.byteLength) {
    if (at + HEADER_BYTES > view.byteLength) refuseDamaged();

    const tag = String.fromCharCode(
      view.getUint8(at),
      view.getUint8(at + 1),
      view.getUint8(at + 2),
      view.getUint8(at + 3),
    );
    const length = view.getUint32(at + 4, true);

    at += HEADER_BYTES;

    if (at + length > view.byteLength) refuseDamaged();

    sections.set(tag, new DataView(view.buffer, view.byteOffset + at, length));
    at += length;
  }

  return sections;
};
