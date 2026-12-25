/** Swap each entry with the one its index reads as backwards in binary. */
const reverseBits = (real: Float64Array, imaginary: Float64Array) => {
  const { length } = real;

  for (let index = 1, other = 0; index < length; index++) {
    let bit = length >> 1;

    for (; (other & bit) !== 0; bit >>= 1) other ^= bit;

    other ^= bit;

    if (index >= other) continue;

    [real[index], real[other]] = [real[other], real[index]];
    [imaginary[index], imaginary[other]] = [imaginary[other], imaginary[index]];
  }
};

/**
 * From a spectrum to a sound, in place: an inverse Fourier transform, not
 * scaled.
 * @param real The real parts, a power of two of them
 * @param imaginary The imaginary parts
 * @internal
 */
export const inverseTransform = (
  real: Float64Array,
  imaginary: Float64Array,
) => {
  const { length } = real;
  const cosines = new Float64Array(length / 2);
  const sines = new Float64Array(length / 2);

  for (let index = 0; index < length / 2; index++) {
    cosines[index] = Math.cos((2 * Math.PI * index) / length);
    sines[index] = Math.sin((2 * Math.PI * index) / length);
  }

  reverseBits(real, imaginary);

  for (let half = 1; half < length; half *= 2) {
    const stride = length / (2 * half);

    for (let start = 0; start < length; start += 2 * half) {
      for (let step = 0; step < half; step++) {
        const even = start + step;
        const odd = even + half;
        const cosine = cosines[step * stride];
        const sine = sines[step * stride];
        const turnedReal = real[odd] * cosine - imaginary[odd] * sine;
        const turnedImaginary = real[odd] * sine + imaginary[odd] * cosine;

        real[odd] = real[even] - turnedReal;
        imaginary[odd] = imaginary[even] - turnedImaginary;
        real[even] += turnedReal;
        imaginary[even] += turnedImaginary;
      }
    }
  }
};
