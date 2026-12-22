import type { Flight } from "@aeronautic/core";
import { useFlight } from "@aeronautic/core/react";
import {
  type CSSProperties,
  type FC,
  type ReactNode,
  type RefObject,
  useContext,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ControlsHostContext } from "./controls-host";

/** The panel an example's controls sit in: over the canvas, or in the host. */
export const Controls: FC<{ children: ReactNode }> = ({ children }) => {
  const host = useContext(ControlsHostContext);

  if (host) return createPortal(children, host);

  return <div className="example-controls">{children}</div>;
};

type RangeProps = {
  label: string;
  min: number;
  max: number;
  step?: number;

  /** What follows the value, such as " m" */
  unit?: string;
};

const TWO_DECIMALS = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

/** A number, on a slider, and how it reads beside its name. */
export const Range: FC<
  RangeProps & {
    value: number;
    reading?: string;
    onChange: (value: number) => void;
  }
> = ({
  label,
  min,
  max,
  step = 0.01,
  unit = "",
  value,
  reading = `${TWO_DECIMALS.format(value)}${unit}`,
  onChange,
}) => {
  const filled = `${((value - min) / (max - min)) * 100}%`;

  return (
    <label>
      <span>{label}</span>
      <output>{reading}</output>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={reading}
        style={{ "--filled": filled } as CSSProperties}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
};

/** A slider that writes one field of the flight round it. */
export const FlightRange: FC<
  RangeProps & {
    start: number;
    write: (flight: Flight, value: number) => void;
  }
> = ({ start, write, ...range }) => {
  const flight = useFlight();
  const [value, setValue] = useState(start);

  return (
    <Range
      {...range}
      value={value}
      onChange={(next) => {
        setValue(next);
        write(flight, next);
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
    label="visibility"
    reading={`${(meters / 1000).toFixed(1)} km`}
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
    <span>{label}</span>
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
    <span>{label}</span>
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
