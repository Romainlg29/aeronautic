import { radiansToDegrees } from "@aeronautic/core";
import { useFlight } from "@aeronautic/core/react";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import { type FC, type RefObject, useRef } from "react";
import { useReadout } from "../shared/readout";

const TEN_TIMES_A_SECOND = { maximumHertz: 10 };

const kilonewtons = (
  model: FlightModelHandle,
  force: "lift" | "drag" | "thrust",
) => `${force} ${Math.round(model.read(force) / 1000)} kN`;

/** By the metre near the ground, by ten higher up. */
const roundedAltitude = (meters: number) =>
  meters < 100 ? Math.round(meters) : Math.round(meters / 10) * 10;

/** What it is doing, and what is turning it. */
export const FlightReadout: FC<{
  model: RefObject<FlightModelHandle | null>;
  className?: string;

  /** How high it is, where the ground curves away from the model's frame */
  altitudeMeters?: () => number;
}> = ({ model, className = "", altitudeMeters }) => {
  const forces = useRef<HTMLSpanElement>(null);
  const mach = useFlight(
    (flight) => flight.mach.toFixed(2),
    TEN_TIMES_A_SECOND,
  );
  const altitude = useFlight(
    (flight) => roundedAltitude(altitudeMeters?.() ?? flight.altitudeMeters),
    TEN_TIMES_A_SECOND,
  );
  const load = useFlight(
    (flight) => flight.loadFactor.toFixed(1),
    TEN_TIMES_A_SECOND,
  );
  const alpha = useFlight(
    (flight) => radiansToDegrees(flight.angleOfAttackRadians).toFixed(0),
    TEN_TIMES_A_SECOND,
  );

  useReadout(forces, () => {
    if (!model.current) return;

    const noseUp = Math.round(model.current.moments().nozzles[0] / 1000);

    return [
      kilonewtons(model.current, "lift"),
      kilonewtons(model.current, "drag"),
      kilonewtons(model.current, "thrust"),
      `nozzles ${noseUp} kN m nose up`,
    ].join(" · ");
  });

  return (
    <span className={`example-note ${className}`}>
      Mach {mach} · {altitude} m · {load} g · {alpha}° angle of attack
      <br />
      <span ref={forces} />
    </span>
  );
};
