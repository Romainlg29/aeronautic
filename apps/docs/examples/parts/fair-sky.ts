import {
  atmosphereParametersForWeather,
  resolveWeatherState,
} from "@earthkit/weather";
import { basePath } from "@/lib/shared";

/**
 * The air of earthkit's fair weather, 40 km clear. The tables that
 * `@earthkit/baked-atmosphere` has are for its default air, and no weather's.
 */
export const FAIR_AIR = atmosphereParametersForWeather(
  resolveWeatherState({ preset: "fair" }),
);

/** Its sky's tables, as `atmosphere.exportTextures()` of 0.1.0-beta.0 wrote them. */
export const FAIR_SKY_TABLES = `${basePath}/fair-sky.bin.gz`;
