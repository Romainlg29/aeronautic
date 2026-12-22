import type { Flight } from "@aeronautic/core";
import { useFlightStore } from "@aeronautic/core/react";
import { type FC, type ReactNode, type RefObject, useState } from "react";

/** The panel an example's controls sit in. */
export const Controls: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="example-controls">{children}</div>
);

type RangeProps = { label: string; min: number; max: number; step?: number };

/** A number, on a slider. */
export const Range: FC<
  RangeProps & { value: number; onChange: (value: number) => void }
> = ({ label, min, max, step = 0.01, value, onChange }) => (
  <label>
    {label}
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onChange(event.target.valueAsNumber)}
    />
  </label>
);

/** A slider that writes one field of the flight round it. */
export const FlightRange: FC<
  RangeProps & {
    start: number;
    write: (flight: Flight, value: number) => void;
  }
> = ({ start, write, ...range }) => {
  const flight = useFlightStore();
  const [value, setValue] = useState(start);

  return (
    <Range
      {...range}
      value={value}
      onChange={(next) => {
        setValue(next);
        if (flight) write(flight, next);
      }}
    />
  );
};

/** How far it is clear, from fog to a clear day, even steps of the ratio. */
export const VisibilityRange: FC<{
  meters: number;
  onChange: (meters: number) => void;
}> = ({ meters, onChange }) => (
  <Range
    label={`visibility ${(meters / 1000).toFixed(1)} km`}
    min={Math.log(500)}
    max={Math.log(50_000)}
    value={Math.log(meters)}
    onChange={(value) => onChange(Math.round(Math.exp(value)))}
  />
);

/** One of a table's entries, by its key. */
export const Choice = <Name extends string>({
  label,
  table,
  value,
  onChange,
}: {
  label: string;
  table: Readonly<Record<Name, { label: string }>>;
  value: Name;
  onChange: (value: Name) => void;
}) => (
  <label>
    {label}
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as Name)}
    >
      {(Object.keys(table) as Name[]).map((name) => (
        <option key={name} value={name}>
          {table[name].label}
        </option>
      ))}
    </select>
  </label>
);

/** Something on or off. */
export const Toggle: FC<{
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}> = ({ label, value, onChange }) => (
  <label>
    {label}
    <input
      type="checkbox"
      checked={value}
      onChange={(event) => onChange(event.target.checked)}
    />
  </label>
);

/** A line under the scene, for `useReadout` to write. */
export const Note: FC<{
  line: RefObject<HTMLSpanElement | null>;
  children?: ReactNode;
}> = ({ line, children }) => (
  <span ref={line} className="example-note">
    {children}
  </span>
);

/** An example's settings, and how to change some of them. */
export const useSettings = <Settings extends object>(start: Settings) => {
  const [settings, setSettings] = useState(start);

  return [
    settings,
    (next: Partial<Settings>) =>
      setSettings((previous) => ({ ...previous, ...next })),
  ] as const;
};
