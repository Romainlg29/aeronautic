import { useEffect, useState } from "react";

/** Runs something once the main thread is idle, and gives how to cancel it. */
const whenIdle = (run: () => void) => {
  // Safari has no requestIdleCallback: a short timeout does the same there
  if (typeof requestIdleCallback !== "function") {
    const timer = setTimeout(run, 300);

    return () => clearTimeout(timer);
  }

  const handle = requestIdleCallback(run, { timeout: 2000 });

  return () => cancelIdleCallback(handle);
};

/** True once the page has loaded and is idle, so its words paint first. */
export const useIdle = () => {
  const [isIdle, setIdle] = useState(false);

  useEffect(() => {
    let cancel: (() => void) | undefined;
    const start = () => {
      cancel = whenIdle(() => setIdle(true));
    };

    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });

    return () => {
      window.removeEventListener("load", start);
      cancel?.();
    };
  }, []);

  return isIdle;
};
