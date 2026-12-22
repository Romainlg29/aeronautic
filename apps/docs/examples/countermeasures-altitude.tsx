import type { FC } from "react";
import CountermeasuresExample from "./countermeasures";

/** Flares and chaff let go high up, the altitude yours to change. */
const CountermeasuresAltitudeExample: FC = () => (
  <CountermeasuresExample start={{ altitudeMeters: 12_000 }} altitude />
);

export default CountermeasuresAltitudeExample;
