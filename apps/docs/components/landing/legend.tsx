import {
  type IndividualKey,
  useFormatForDisplay,
} from "@tanstack/react-hotkeys";
import type { FC } from "react";
import { cn } from "@/lib/cn";
import { useKeyHold } from "./keyboard";

/** The keys, and what they do. */
const LEGEND: [keys: IndividualKey[], does: string][] = [
  [["W", "S", "ArrowUp", "ArrowDown"], "Pitch"],
  [["A", "D", "ArrowLeft", "ArrowRight"], "Roll"],
  [["Q", "E"], "Yaw"],
  [["Shift", "Control"], "Throttle"],
  [["G"], "Gear"],
  [["F"], "Flaps"],
  [["H"], "Air brake"],
  [["C"], "Flares"],
  [["V"], "Chaff"],
];

/** One key, lit while it is held. */
const Key: FC<{ name: IndividualKey }> = ({ name }) => {
  const isDown = useKeyHold(name);
  const formatForDisplay = useFormatForDisplay();

  return (
    <kbd
      className={cn(
        "inline-flex min-w-6 items-center justify-center rounded border px-1.5 py-0.5 font-mono text-[11px] transition-colors",
        isDown
          ? "border-white bg-white text-black"
          : "border-white/20 bg-white/5 text-white/85",
      )}
    >
      {formatForDisplay(name)}
    </kbd>
  );
};

/** The keys that fly it, each lit while held. */
export const Legend: FC = () => (
  <aside className="hero-legend">
    <p>Fly it from the keyboard</p>
    <dl>
      {LEGEND.map(([keys, does]) => (
        <div key={does} className="contents">
          <dt>
            {keys.map((name) => (
              <Key key={name} name={name} />
            ))}
          </dt>
          <dd>{does}</dd>
        </div>
      ))}
    </dl>
    <small>Drag to look round, scroll to zoom</small>
  </aside>
);
