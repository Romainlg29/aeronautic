/**
 * Compares two pictures, in the page: the browser reads the PNGs, so the check
 * needs no image library.
 * @param pictures Both in base64, and the level a pixel may move by
 * @returns The share of pixels over it, and the greatest move
 */
export const compareInPage = async ({ before, after, level }) => {
  const read = async (base64) => {
    const response = await fetch(`data:image/png;base64,${base64}`);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");

    context.drawImage(bitmap, 0, 0);

    return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
  };
  const [first, second] = await Promise.all([read(before), read(after)]);
  let changed = 0;
  let greatest = 0;

  for (let index = 0; index < first.length; index += 4) {
    const move = Math.max(
      Math.abs(first[index] - second[index]),
      Math.abs(first[index + 1] - second[index + 1]),
      Math.abs(first[index + 2] - second[index + 2]),
    );

    greatest = Math.max(greatest, move);
    if (move > level) changed++;
  }

  return { share: changed / (first.length / 4), greatest };
};
