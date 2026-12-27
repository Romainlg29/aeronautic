/**
 * The same number every time for the same seed and draw, so nothing drawn
 * from it has to be kept from frame to frame.
 * @param seed Whose number it is
 * @param draw Which of its numbers
 * @returns A number in [0, 1)
 * @hot
 * @internal
 */
export const randomShare = (seed: number, draw: number): number => {
  let mixed = (Math.imul(seed | 0, 0x9e3779b1) + (draw | 0)) | 0;

  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);

  return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296;
};
