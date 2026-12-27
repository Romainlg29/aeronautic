// Without React: the tires themselves, and the defaults. The components are in
// `@aeronautic/tires/react`, the physics behind them in
// `@aeronautic/tires/physics`

export { Tires } from "./Tires";
export {
  defaultTiresSettings,
  type TiresOptions,
  type TiresSettings,
  type TiresState,
} from "./tiresOptions";
export {
  resolveTireQuality,
  TIRE_QUALITY,
  type Tire,
  type TireAir,
  type TireLook,
  type TireMount,
  type TireQuality,
  type TireQualityName,
  type TireRunway,
} from "./types";
