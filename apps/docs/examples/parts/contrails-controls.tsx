import type { FC, ReactNode } from "react";
import { Choice, Controls, Range } from "../shared/controls";
import { written } from "../shared/readout";

/**
 * Level flight, and a level turn: a bank tilts the lift, whose level share
 * turns the aircraft and whose vertical share must still hold its weight.
 */
export const FLIGHTS = {
  cruise: {
    label: "Cruise: level, Mach 0.85",
    bankDegrees: 0,
    metersPerSecond: 250,
  },
  turn: {
    label: "Level turn: 60° bank, 2 g",
    bankDegrees: 60,
    metersPerSecond: 250,
  },
  supersonic: {
    label: "Supersonic: level, Mach 1.2",
    bankDegrees: 0,
    metersPerSecond: 354,
  },
};

/** Dry, the engines hold the flight; in reheat they burn six times the fuel. */
export const ENGINES = {
  dry: { label: "Dry", throttle: 1 },
  reheat: { label: "Full reheat", throttle: 1.1 },
};

/** What the engines push against. */
const DRAGS = {
  estimated: { label: "A ninth of the lift" },
  captured: { label: "The fighter's own, captured" },
};

const FUELS = {
  kerosene: { label: "Kerosene" },
  hydrogen: { label: "Hydrogen" },
};

export type ContrailsChoices = {
  flight: keyof typeof FLIGHTS;
  engines: keyof typeof ENGINES;
  drag: keyof typeof DRAGS;
  altitudeMeters: number;
  iceHumidity: number;
  fuel: keyof typeof FUELS;
};

/** Cruise at the tropopause, in air a little supersaturated over ice. */
export const START_SETTINGS: ContrailsChoices = {
  flight: "cruise",
  engines: "dry",
  drag: "estimated",
  altitudeMeters: 11_000,
  iceHumidity: 1.12,
  fuel: "kerosene",
};

/** The flight, the engines, the drag, the fuel, the altitude and the humidity over ice. */
export const ContrailsControls: FC<{
  settings: ContrailsChoices;
  change: (next: Partial<ContrailsChoices>) => void;
  children?: ReactNode;
}> = ({ settings, change, children }) => (
  <Controls>
    {children}
    <Choice
      label="flight"
      table={FLIGHTS}
      value={settings.flight}
      onChange={(flight) => change({ flight })}
    />
    <Choice
      label="engines"
      table={ENGINES}
      value={settings.engines}
      onChange={(engines) => change({ engines })}
    />
    <Choice
      label="drag"
      table={DRAGS}
      value={settings.drag}
      onChange={(drag) => change({ drag })}
    />
    <Choice
      label="fuel"
      table={FUELS}
      value={settings.fuel}
      onChange={(fuel) => change({ fuel })}
    />
    <Range
      label="altitude"
      reading={`${(settings.altitudeMeters / 1000).toFixed(1)} km`}
      min={6000}
      max={13_000}
      step={100}
      value={settings.altitudeMeters}
      onChange={(altitudeMeters) => change({ altitudeMeters })}
    />
    <Range
      label="humidity over ice"
      reading={written.percent(settings.iceHumidity)}
      min={0.4}
      max={1.4}
      value={settings.iceHumidity}
      onChange={(iceHumidity) => change({ iceHumidity })}
    />
  </Controls>
);
