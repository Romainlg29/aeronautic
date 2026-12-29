/**
 * Refuse a file, and say what to do about it.
 * @param what What is wrong with it
 * @internal
 */
export const refuse = (what: string): never => {
  throw new Error(
    `@aeronautic/flight-model: ${what}. Capture the model again with \`flight-capture\`.`,
  );
};

/** @internal */
export const refuseDamaged = (): never => refuse("this flight data is damaged");
