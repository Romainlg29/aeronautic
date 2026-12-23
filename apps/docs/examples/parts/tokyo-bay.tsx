import { CloudShadows, Clouds } from "@earthkit/clouds/react";
import {
  Imagery,
  QuantizedMeshSource,
  QuantizedMeshWaterMask,
  RasterTileSource,
  Terrain,
} from "@earthkit/globe/react";
import { Water, WaterWaveMesh, WaterWaves } from "@earthkit/water/react";
import {
  LensDroplets,
  Lightning,
  Precipitation,
} from "@earthkit/weather/effects/react";
import { WeatherClouds, WeatherWater } from "@earthkit/weather/react";
import type { FC } from "react";
import { CityTiles } from "./city-tiles";

/** Over the canals of Toyosu and Ariake, on Tokyo Bay. */
export const CENTER = { longitudeDegrees: 139.788, latitudeDegrees: 35.643 };

/** The sea's height over the ellipsoid there: the geoid's. */
export const SEA_LEVEL_METERS = 36.5;

const TERRAIN = "https://terrain.reearth.land/cesium-mesh/ellipsoid/";
const PHOTOGRAPHS =
  "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg";
const BUILDINGS =
  "https://assets.cms.plateau.reearth.io/assets/80/e01efb-831d-4752-a10e-63b407ee2201/13108_koto-ku_pref_2025_citygml_1_op_bldg_3dtiles_13108_koto-ku_lod2/tileset.json";

const link = (href: string, text: string) => `<a href="${href}">${text}</a>`;

/** Who made what is on screen, as their licences ask. */
const TERRAIN_CREDITS = [
  link("https://terrain.reearth.land/", "Re:Earth Terrain"),
  link("https://mapterhorn.com/", "Mapterhorn"),
  link("https://www.openstreetmap.org/copyright", "© OpenStreetMap"),
];
const PHOTOGRAPHS_CREDIT = link(
  "https://maps.gsi.go.jp/development/ichiran.html",
  "GSI Japan",
);
export const BUILDINGS_CREDIT = link(
  "https://www.mlit.go.jp/plateau/",
  "Project PLATEAU, MLIT Japan",
);

/** The ground, its photographs, and the buildings in 3D Tiles. */
export const TokyoBay: FC = () => (
  <>
    <Terrain>
      <QuantizedMeshSource url={TERRAIN} attribution={TERRAIN_CREDITS}>
        <QuantizedMeshWaterMask />
      </QuantizedMeshSource>
    </Terrain>
    <Imagery>
      <RasterTileSource
        url={PHOTOGRAPHS}
        levels={19}
        attribution={PHOTOGRAPHS_CREDIT}
      />
    </Imagery>
    <CityTiles url={BUILDINGS} />
  </>
);

/** The clouds, the sea and what falls, all from the weather round them. */
export const BayWeather: FC = () => (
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
    <LensDroplets />
  </>
);
