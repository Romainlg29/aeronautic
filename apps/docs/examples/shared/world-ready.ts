import { useEarthLoaded } from "@earthkit/globe/react";
import { useEffect, useState } from "react";

/**
 * Whether earthkit's first view has loaded, or has had long enough to.
 * @param longestWaitSeconds When to go on without it
 */
export const useWorldReady = (longestWaitSeconds: number) => {
  const isLoaded = useEarthLoaded();
  const [hasWaited, setHasWaited] = useState(false);

  useEffect(() => {
    const timer = setTimeout(
      () => setHasWaited(true),
      longestWaitSeconds * 1000,
    );

    return () => clearTimeout(timer);
  }, [longestWaitSeconds]);

  return isLoaded || hasWaited;
};
