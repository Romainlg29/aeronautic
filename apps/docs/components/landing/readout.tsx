import type { FlightValues } from "@aeronautic/core";
import { useFlight } from "@aeronautic/core/react";
import type { FC } from "react";

const TEN_TIMES_A_SECOND = { maximumHertz: 10 };

/** What is hanging out of the aircraft, in words. */
const hanging = ({ gear, flaps, airbrake }: FlightValues) => {
  const out: string[] = [];

  if (gear > 0.5) out.push("gear");
  if (flaps > 0) out.push(`flaps ${flaps < 1 ? "combat" : "landing"}`);
  if (airbrake > 0.5) out.push("brake");

  return out.map((part) => ` · ${part}`).join("");
};

/** What the HUD shows, rendered ten times a second at most. */
export const Readout: FC = () => {
  const mach = useFlight(
    (flight) => flight.mach.toFixed(2),
    TEN_TIMES_A_SECOND,
  );
  const load = useFlight(
    (flight) => flight.loadFactor.toFixed(1),
    TEN_TIMES_A_SECOND,
  );
  const throttle = useFlight(
    (flight) => Math.round(flight.throttle * 100),
    TEN_TIMES_A_SECOND,
  );
  const configuration = useFlight(hanging);

  return (
    <p className="hero-readout">
      Mach {mach} · {load} g · thr {throttle} %{throttle > 100 && " WEP"}
      {configuration}
    </p>
  );
};
