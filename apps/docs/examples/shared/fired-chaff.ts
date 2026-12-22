import type { CountermeasuresHandle } from "@aeronautic/countermeasures/react";
import { type RefObject, useEffect, useRef } from "react";

/** Lets a program go as chaff, a cloud a cartridge, at each new count. */
export const useFiredChaff = (
  countermeasures: RefObject<CountermeasuresHandle | null>,
  count: number,
  program?: { salvo: number; burst: number },
) => {
  const fired = useRef(count);

  useEffect(() => {
    if (count === fired.current) return;

    fired.current = count;
    countermeasures.current?.fire({ ...program, payload: "chaff" });
  }, [countermeasures, count, program]);
};
