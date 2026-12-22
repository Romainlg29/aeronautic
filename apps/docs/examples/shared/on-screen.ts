import { useEffect, useRef, useState } from "react";

/**
 * Whether an element is on screen, so its canvas only draws while it is.
 * @returns The ref to put on it, and whether it is
 */
export const useOnScreen = () => {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = frame.current;

    if (!element) return;

    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry?.isIntersecting ?? false),
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return [frame, visible] as const;
};
