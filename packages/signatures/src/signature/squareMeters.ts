const LEVELS = 256;
const LEAST_SQUARE_METERS = 1e-3;
const QUARTER_DECIBEL = 1.059_253_725_177_288_9;

const createLevels = (): Float32Array => {
  const levels = new Float32Array(LEVELS);
  let squareMeters = LEAST_SQUARE_METERS;

  for (let level = 1; level < LEVELS; level++) {
    levels[level] = squareMeters;
    squareMeters *= QUARTER_DECIBEL;
  }

  return levels;
};

/** The square meters that each byte stands for. 0 is nothing at all */
export const SQUARE_METERS = /* @__PURE__ */ createLevels();
