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
import { useHeightOverSea } from "./parts/harbor-flight";
import { PilotedFighter } from "./parts/piloted-fighter";
import { exposureAt, START_EV100 } from "./shared/atmosphere-units";
import {
  DAY,
  WEATHERS,
  type WeatherName,
  YokohamaPanel,
} from "./parts/yokohama-panel";
import { YOKOHAMA_STARTS, type YokohamaStart } from "./parts/yokohama-starts";
import { useEarthLight } from "./shared/earth-light";
import { EarthVolumes } from "./shared/earth-volumes";
import { useNewFlight } from "./shared/flights";
import { ExampleCanvas } from "./shared/stage";

/** Late in the afternoon: a high sun leaves the plumes pale and the city flat. */
const START_HOUR = 17.75;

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

type Flown = {
  pilot: RefObject<Partial<PilotInput>>;
  model: RefObject<FlightModelHandle | null>;
};

/** The world, the fighter in it, and the camera exposed for the light there. */
const Scene: FC<Flown & { openedByEv: number; start: YokohamaStart }> = ({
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
  const pilot = useRef<Partial<PilotInput>>({
    throttle: YOKOHAMA_STARTS.city.throttle,
  });
  const model = useRef<FlightModelHandle>(null);
  const heightOverSea = useHeightOverSea(model);
  const [start, setStart] = useState<YokohamaStart>("city");
  const [hour, setHour] = useState(START_HOUR);
  const [weather, setWeather] = useState<WeatherName>("fair");

  const startFrom = (next: YokohamaStart) => {
    pilot.current.throttle = YOKOHAMA_STARTS[next].throttle;
    setStart(next);
  };

  return (
    <FlightProvider flight={flight}>
      <World hour={hour}>
        <ExampleCanvas
          fov={50}
          reversedDepthBuffer
          overlay={
            <>
              <YokohamaPanel
                pilot={pilot}
                start={start}
                onStart={startFrom}
                hour={hour}
                onHour={setHour}
                weather={weather}
                onWeather={setWeather}
              />
              <FlightReadout
                model={model}
                altitudeMeters={heightOverSea}
                className="example-over-credits"
              />
            </>
          }
        >
          <Earth>
            <WeatherProvider preset={weather}>
              <Scene
                pilot={pilot}
                model={model}
                start={start}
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
