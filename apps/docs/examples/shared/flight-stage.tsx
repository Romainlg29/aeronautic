import type { Flight } from "@aeronautic/core";
import { FlightProvider } from "@aeronautic/core/react";
import type { FC } from "react";
import { AtmosphereStage, type AtmosphereStageProps } from "./atmosphere";
import { Stage, type StageProps } from "./stage";

/**
 * A stage with one flight, for the sliders over the canvas and for the scene
 * in it. It is given twice, since context may not cross into the canvas.
 */
export const FlightStage: FC<StageProps & { flight: Flight }> = ({
  flight,
  children,
  ...stage
}) => (
  <FlightProvider flight={flight}>
    <Stage {...stage}>
      <FlightProvider flight={flight}>{children}</FlightProvider>
    </Stage>
  </FlightProvider>
);

/** The same under earthkit's atmosphere, as high as the flight is. */
export const FlightAtmosphereStage: FC<
  AtmosphereStageProps & { flight: Flight }
> = (props) => (
  <FlightProvider flight={props.flight}>
    <AtmosphereStage {...props} />
  </FlightProvider>
);
