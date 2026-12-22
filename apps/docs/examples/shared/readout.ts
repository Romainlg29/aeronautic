import { type RefObject, useEffect, useRef } from "react";

const READOUT_MILLISECONDS = 100;

/**
 * Writes a line of text ten times a second, without a render and outside the
 * frame loop: the words cost more than a frame should spend on them.
 * @param line The element it goes in
 * @param describe What it says now, or nothing while there is nothing to say
 */
export const useReadout = (
  line: RefObject<HTMLElement | null>,
  describe: () => string | undefined,
) => {
  const latest = useRef(describe);

  useEffect(() => {
    latest.current = describe;
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const text = latest.current();

      if (line.current && text !== undefined) line.current.textContent = text;
    }, READOUT_MILLISECONDS);

    return () => clearInterval(timer);
  }, [line]);
};

const percent = (share: number) => `${(share * 100).toFixed(0)} %`;
const degrees = (radians: number) =>
  `${((radians * 180) / Math.PI).toFixed(1)}°`;
const celsius = (kelvin: number) => `${(kelvin - 273.15).toFixed(1)} °C`;

/** How the readouts write a share, an angle and a temperature. */
export const written = { percent, degrees, celsius };
