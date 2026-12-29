import type { PilotInput } from "@aeronautic/flight-model";
import {
  type FC,
  type RefObject,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import { Range } from "../shared/controls";
import { isTyping } from "../shared/is-typing";

/** All of the reheat, and how much of it a press of a key is. */
const FULL = 1.1;
const STEP = 0.05;

/** The throttle: a slider, or R to open it and F to close it. */
export const ThrottleRange: FC<{
  pilot: RefObject<Partial<PilotInput>>;

  /** A helicopter's is its lever */
  label?: string;
  most?: number;
}> = ({ pilot, label = "throttle", most = FULL }) => {
  const [throttle, setThrottle] = useState(pilot.current.throttle ?? 0);

  const throttleTo = (value: number) => {
    const next = Math.max(0, Math.min(most, value));

    pilot.current.throttle = next;
    setThrottle(next);
  };

  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) {
      return;
    }

    const key = event.key.toLowerCase();

    if (key !== "r" && key !== "f") return;

    // Or a list with the focus goes to its entry by that letter
    event.preventDefault();
    throttleTo(throttle + (key === "r" ? STEP : -STEP));
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => press(event);

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Range
      label={label}
      min={0}
      max={most}
      value={throttle}
      onChange={throttleTo}
    />
  );
};
