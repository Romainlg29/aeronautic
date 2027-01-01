import type { PilotInput } from "@aeronautic/flight-model";
import type { WeatherPreset } from "@earthkit/weather";
import type { FC, RefObject } from "react";
import { Choice, Controls, FlightRange, Range } from "../shared/controls";
import { Stick } from "./stick";
import { ThrottleRange } from "./throttle-range";
import { YOKOHAMA_STARTS, type YokohamaStart } from "./yokohama-starts";

/** A humid summer day: what a hard pull needs to show. */
export const DAY = { temperatureOffsetKelvin: 10, relativeHumidity: 0.85 };

/**
 * Each, and how far to open the camera over what its meter says, in stops: the
 * sea is dark on a clear day, and a storm metered as grey is not one.
 */
export const WEATHERS = {
  clear: { label: "Clear", openedByEv: 0.75 },
  fair: { label: "Fair", openedByEv: 0.75 },
  hazy: { label: "Hazy", openedByEv: 0.5 },
  overcast: { label: "Overcast", openedByEv: 0 },
  rain: { label: "Rain", openedByEv: -0.5 },
  storm: { label: "Storm", openedByEv: -1.25 },
  snow: { label: "Snow", openedByEv: 0 },
} satisfies Partial<
  Record<WeatherPreset, { label: string; openedByEv: number }>
>;

export type WeatherName = keyof typeof WEATHERS;

const clockAt = (hour: number) =>
  `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;

type YokohamaPanelProps = {
  pilot: RefObject<Partial<PilotInput>>;
  start: YokohamaStart;
  onStart: (start: YokohamaStart) => void;
  hour: number;
  onHour: (hour: number) => void;
  weather: WeatherName;
  onWeather: (weather: WeatherName) => void;
};

/** The stick, the throttle, and the day it flies in. */
export const YokohamaPanel: FC<YokohamaPanelProps> = ({
  pilot,
  start,
  onStart,
  hour,
  onHour,
  weather,
  onWeather,
}) => (
  <Controls>
    <Stick pilot={pilot} />
    <ThrottleRange key={start} pilot={pilot} />
    <Choice
      label="start"
      table={YOKOHAMA_STARTS}
      value={start}
      onChange={onStart}
    />
    <Choice
      label="weather"
      table={WEATHERS}
      value={weather}
      onChange={onWeather}
    />
    <Range
      label="time in Yokohama"
      reading={clockAt(hour)}
      min={4}
      max={20}
      step={0.25}
      value={hour}
      onChange={onHour}
    />
    <FlightRange
      label="humidity"
      min={0.4}
      max={1}
      start={DAY.relativeHumidity}
      write={(flight, relativeHumidity) => flight.set({ relativeHumidity })}
    />
  </Controls>
);
