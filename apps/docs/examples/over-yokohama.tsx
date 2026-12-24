import { FlightProvider } from "@aeronautic/core/react";
import type { PilotInput } from "@aeronautic/flight-model";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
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
import {
  type FC,
  type ReactNode,
  type RefObject,
  useMemo,
  useRef,
  useState,
} from "react";
import { type Group, MathUtils } from "three";
import {
  HarborWeather,
  BUILDINGS_CREDIT,
  CENTER,
  Yokohama,
} from "./parts/yokohama";
import { FAIR_AIR, FAIR_SKY_TABLES } from "./parts/fair-sky";
import { FlightReadout } from "./parts/flight-readout";
import { PilotedFighter, START } from "./parts/piloted-fighter";
import { Stick } from "./parts/stick";
import { exposureAt, START_EV100 } from "./shared/atmosphere-units";
import { ThrottleRange } from "./parts/throttle-range";
import { Choice, Controls, FlightRange, Range } from "./shared/controls";
import { useEarthLight } from "./shared/earth-light";
import { EarthVolumes } from "./shared/earth-volumes";
import { useNewFlight } from "./shared/flights";
import { ExampleCanvas } from "./shared/stage";

/** A humid summer day: what a hard pull needs to show. */
const DAY = { temperatureOffsetKelvin: 10, relativeHumidity: 0.85 };

/** Late in the afternoon: a high sun leaves the plumes pale and the city flat. */
const START_HOUR = 17.75;

/**
 * Each, and how far to open the camera over what its meter says, in stops: the
 * sea is dark on a clear day, and a storm metered as grey is not one.
 */
const WEATHERS = {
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

type WeatherName = keyof typeof WEATHERS;

/** From this light down to that, in EV, a grey weather is closed down for less. */
const DAY_EV100 = 12;
const NIGHT_EV100 = 7;

/**
 * How far to open the camera in a weather: what is taken off a storm for it not
 * to come out pale by day would leave nothing to see of it at night.
 */
const openedAt = (ev100: number, openedByEv: number) =>
  openedByEv > 0
    ? openedByEv
    : openedByEv * MathUtils.smoothstep(ev100, NIGHT_EV100, DAY_EV100);

/** Japan is nine hours ahead of UTC, the year round. */
const dateAt = (hour: number) =>
  new Date(Date.UTC(2026, 5, 21) + (hour - 9) * 3_600_000);

const clockAt = (hour: number) =>
  `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;

type Flown = {
  pilot: RefObject<Partial<PilotInput>>;
  model: RefObject<FlightModelHandle | null>;
};

/** The world, the fighter in it, and the camera exposed for the light there. */
const Scene: FC<Flown & { openedByEv: number }> = ({
  openedByEv,
  ...flown
}) => {
  const place = useRef<Group>(null);
  const light = useEarthLight(place);
  const ev100 = light?.ev100 ?? START_EV100;

  return (
    <>
      <Yokohama />
      <RenderPipeline>
        <Atmosphere
          initialParameters={FAIR_AIR}
          initialPrecomputedTextures={FAIR_SKY_TABLES}
          exposure={exposureAt(ev100 - openedAt(ev100, openedByEv))}
        >
          <AtmosphereStandInSky />
        </Atmosphere>
        <HarborWeather>
          <EarthVolumes around={place}>
            <PilotedFighter
              {...flown}
              place={place}
              light={light}
              temperatureOffsetKelvin={DAY.temperatureOffsetKelvin}
            />
          </EarthVolumes>
        </HarborWeather>
      </RenderPipeline>
      <AttributionControl
        className="example-note example-credits"
        customAttribution={BUILDINGS_CREDIT}
      />
    </>
  );
};

type PanelProps = {
  pilot: Flown["pilot"];
  hour: number;
  onHour: (hour: number) => void;
  weather: WeatherName;
  onWeather: (weather: WeatherName) => void;
};

const Panel: FC<PanelProps> = ({ pilot, hour, onHour, weather, onWeather }) => (
  <Controls>
    <Stick pilot={pilot} />
    <ThrottleRange pilot={pilot} />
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
 * The fighter, yours to fly over Yokohama, in a world that is all earthkit's:
 * its terrain, its sea and its sky, the city in 3D Tiles, and its weather,
 * whose rain falls over the plumes and the vapour.
 */
const OverYokohama: FC = () => {
  const flight = useNewFlight(DAY);
  const pilot = useRef<Partial<PilotInput>>({ throttle: START.throttle });
  const model = useRef<FlightModelHandle>(null);
  const [hour, setHour] = useState(START_HOUR);
  const [weather, setWeather] = useState<WeatherName>("fair");

  return (
    <FlightProvider flight={flight}>
      <World hour={hour}>
        <ExampleCanvas
          fov={50}
          reversedDepthBuffer
          overlay={
            <>
              <Panel
                pilot={pilot}
                hour={hour}
                onHour={setHour}
                weather={weather}
                onWeather={setWeather}
              />
              <FlightReadout model={model} className="example-over-credits" />
            </>
          }
        >
          <Earth>
            <WeatherProvider preset={weather}>
              <Scene
                pilot={pilot}
                model={model}
                openedByEv={WEATHERS[weather].openedByEv}
              />
            </WeatherProvider>
          </Earth>
        </ExampleCanvas>
      </World>
    </FlightProvider>
  );
};

export default OverYokohama;
