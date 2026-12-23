import { CloudShadows, Clouds } from "@earthkit/clouds/react";
import {
  Imagery,
  RasterDemSource,
  RasterTileSource,
  Terrain,
  useEarthLoaded,
} from "@earthkit/globe/react";
import { Water, WaterWaveMesh, WaterWaves } from "@earthkit/water/react";
import { Lightning, Precipitation } from "@earthkit/weather/effects/react";
import { WeatherClouds, WeatherWater } from "@earthkit/weather/react";
import { type FC, useEffect, useState } from "react";
import { CityTiles } from "./city-tiles";

/** Over the harbour, east of Minato Mirai's towers. */
export const CENTER = { longitudeDegrees: 139.652, latitudeDegrees: 35.456 };

/**
 * How high the sea is over the ellipsoid there. The ground is measured from the
 * sea and drawn from the ellipsoid; the buildings are measured from that.
 */
const GEOID_METERS = 36.1;

/** Finer tiles than its last are not asked for: a 404 each. */
const GROUND_ZOOM = 15;
const GROUND = "https://tiles.mapterhorn.com/{z}/{x}/{y}.webp";
const PHOTOGRAPHS =
  "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg";

/**
 * Its two wards on the harbour, Nishi and Naka, bare. With their photographs a
 * tile is up to 340 MB on the GPU, and there are some hundred in view.
 */
const BUILDINGS = [
  "https://assets.cms.plateau.reearth.io/assets/72/f0f73f-48ab-4661-a6b6-38290e2e05fb/14100_yokohama-shi_city_2024_citygml_2_op_bldg_3dtiles_14103_nishi-ku_lod2_no_texture/tileset.json",
  "https://assets.cms.plateau.reearth.io/assets/db/a01618-1d97-4212-ba0f-4bee03df7a43/14100_yokohama-shi_city_2024_citygml_2_op_bldg_3dtiles_14104_naka-ku_lod2_no_texture/tileset.json",
];

const link = (href: string, text: string) => `<a href="${href}">${text}</a>`;

/** Who made what is on screen, as their licences ask. */
const GROUND_CREDIT = link(
  "https://mapterhorn.com/attribution",
  "© Mapterhorn",
);
const PHOTOGRAPHS_CREDIT = link(
  "https://maps.gsi.go.jp/development/ichiran.html",
  "GSI Japan",
);
export const BUILDINGS_CREDIT = link(
  "https://www.mlit.go.jp/plateau/",
  "Project PLATEAU, MLIT Japan",
);

/** How long the city waits for a ground that never says it has loaded. */
const LONGEST_WAIT_MILLISECONDS = 30_000;

/**
 * The buildings in 3D Tiles, once there is ground to stand them on: loaded
 * together, their thousand tiles come first and the ground is last.
 */
const City: FC = () => {
  const isGroundLoaded = useEarthLoaded();
  const [hasWaited, setHasWaited] = useState(false);

  useEffect(() => {
    const timer = setTimeout(
      () => setHasWaited(true),
      LONGEST_WAIT_MILLISECONDS,
    );

    return () => clearTimeout(timer);
  }, []);

  if (!isGroundLoaded && !hasWaited) return null;

  return BUILDINGS.map((url) => (
    <CityTiles
      key={url}
      url={url}
      center={CENTER}
      loweredByMeters={GEOID_METERS}
    />
  ));
};

/** The ground, its photographs, and the city. */
export const Yokohama: FC = () => (
  <>
    <Terrain>
      <RasterDemSource
        url={GROUND}
        encoding="terrarium"
        maximumZoom={GROUND_ZOOM}
        flattenBelowSeaLevel
        attribution={GROUND_CREDIT}
      />
    </Terrain>
    <Imagery>
      <RasterTileSource
        url={PHOTOGRAPHS}
        levels={18}
        attribution={PHOTOGRAPHS_CREDIT}
      />
    </Imagery>
    <City />
  </>
);

/** The clouds, the sea and what falls, all from the weather round them. */
export const HarborWeather: FC = () => (
  <>
    <Clouds>
      <CloudShadows />
      <WeatherClouds />
    </Clouds>
    <Water preset="coastal">
      <WeatherWater />
      <WaterWaves />
      <WaterWaveMesh />
    </Water>
    <Precipitation />
    <Lightning />
  </>
);
