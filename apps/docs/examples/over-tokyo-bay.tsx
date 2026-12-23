import { degreesToRadians } from "@aeronautic/core";
import { FlightProvider } from "@aeronautic/core/react";
import {
  Atmosphere,
  AtmosphereStandInSky,
  AttributionControl,
  Earth,
  EarthProvider,
  RenderPipeline,
} from "@earthkit/globe/react";
import type { WeatherPreset } from "@earthkit/weather";
import { WeatherProvider } from "@earthkit/weather/react";
import { type FC, type ReactNode, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import {
  BayWeather,
  BUILDINGS_CREDIT,
  CENTER,
  TokyoBay,
} from "./parts/tokyo-bay";
import { TurningFighter } from "./parts/turning-fighter";
import { exposureAt, START_EV100 } from "./shared/atmosphere-units";
import { Choice, Controls, FlightRange, Range } from "./shared/controls";
import { useEarthLight } from "./shared/earth-light";
import { EarthVolumes } from "./shared/earth-volumes";
import { useNewFlight } from "./shared/flights";
import { ExampleCanvas } from "./shared/stage";

const START = {
  altitudeMeters: 320,
  airspeedMetersPerSecond: 215,
  temperatureOffsetKelvin: 10,
  relativeHumidity: 0.9,
  throttle: 1.1,

  // The stick held back, for the turn
  angleOfAttackRadians: degreesToRadians(12),
  pitch: 0.6,
};
const START_HOUR = 15.5;

/** Over what the meter says, in stops: the sea and the city are dark. */
const OPENED_BY_EV = 0.75;

const WEATHERS = {
  clear: { label: "Clear" },
  fair: { label: "Fair" },
  hazy: { label: "Hazy" },
  overcast: { label: "Overcast" },
  rain: { label: "Rain" },
  storm: { label: "Storm" },
  snow: { label: "Snow" },
} satisfies Partial<Record<WeatherPreset, { label: string }>>;

type WeatherName = keyof typeof WEATHERS;

/** Tokyo is nine hours ahead of UTC, the year round. */
const dateAt = (hour: number) =>
  new Date(Date.UTC(2026, 5, 21) + (hour - 9) * 3_600_000);

const clockAt = (hour: number) =>
  `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;

/** The world, the fighter in it, and the camera exposed for the light there. */
const Scene: FC = () => {
  const place = useRef<Group>(null);
  const light = useEarthLight(place);

  return (
    <>
      <TokyoBay />
      <RenderPipeline>
        <Atmosphere
          exposure={exposureAt((light?.ev100 ?? START_EV100) - OPENED_BY_EV)}
        >
          <AtmosphereStandInSky />
        </Atmosphere>
        <BayWeather />
        <EarthVolumes>
          <TurningFighter place={place} light={light} />
        </EarthVolumes>
      </RenderPipeline>
      <AttributionControl
        className="example-note example-credits"
        customAttribution={BUILDINGS_CREDIT}
      />
    </>
  );
};

type PanelProps = {
  hour: number;
  onHour: (hour: number) => void;
  weather: WeatherName;
  onWeather: (weather: WeatherName) => void;
};

const Panel: FC<PanelProps> = ({ hour, onHour, weather, onWeather }) => (
  <Controls>
    <Choice
      label="weather"
      table={WEATHERS}
      value={weather}
      onChange={onWeather}
    />
    <Range
      label="time in Tokyo"
      reading={clockAt(hour)}
      min={4}
      max={20}
      step={0.25}
      value={hour}
      onChange={onHour}
    />
    <FlightRange
      label="altitude"
      unit=" m"
      min={230}
      max={3000}
      step={10}
      start={START.altitudeMeters}
      write={(flight, altitudeMeters) => flight.set({ altitudeMeters })}
    />
    <FlightRange
      label="throttle"
      min={0}
      max={1.1}
      start={START.throttle}
      write={(flight, throttle) => flight.set({ throttle })}
    />
    <FlightRange
      label="humidity"
      min={0.4}
      max={1}
      start={START.relativeHumidity}
      write={(flight, relativeHumidity) => flight.set({ relativeHumidity })}
    />
  </Controls>
);

const World: FC<{ hour: number; children: ReactNode }> = ({
  hour,
  children,
}) => {
  const date = useMemo(() => dateAt(hour), [hour]);

  return (
    <EarthProvider
      date={date}
      initialView={{
        center: [CENTER.longitudeDegrees, CENTER.latitudeDegrees, 0],
        distanceMeters: 3000,
      }}
    >
      {children}
    </EarthProvider>
  );
};

/**
 * The fighter turning hard over Tokyo Bay, in a world that is all earthkit's:
 * its terrain, its sea and its sky, the city in 3D Tiles, and its weather,
 * whose rain falls over the plumes and the vapour.
 */
const OverTokyoBay: FC = () => {
  const flight = useNewFlight(START);
  const [hour, setHour] = useState(START_HOUR);
  const [weather, setWeather] = useState<WeatherName>("fair");

  return (
    <FlightProvider flight={flight}>
      <World hour={hour}>
        <ExampleCanvas
          fov={50}
          reversedDepthBuffer
          overlay={
            <Panel
              hour={hour}
              onHour={setHour}
              weather={weather}
              onWeather={setWeather}
            />
          }
        >
          <Earth>
            <WeatherProvider preset={weather}>
              <Scene />
            </WeatherProvider>
          </Earth>
        </ExampleCanvas>
      </World>
    </FlightProvider>
  );
};

export default OverTokyoBay;
