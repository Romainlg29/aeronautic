import type { BodyContact, PilotInput } from "@aeronautic/flight-model";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import { type FC, useRef } from "react";
import { RUNWAY_CHOICES, RunwayControls } from "./parts/runway-controls";
import { RunwayFighter } from "./parts/runway-fighter";
import { Note, useSettings } from "./shared/controls";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";
import { useReadout } from "./shared/readout";

const KNOTS_PER_METER_PER_SECOND = 3600 / 1852;

const contact = { isOnGround: false, part: "" } satisfies BodyContact;

/** What it stands on, or slides on. */
const describeContact = (model: FlightModelHandle) => {
  const wheels = model.read("wheelsOnGround");

  model.writeBody(contact);
  if (contact.isOnGround && contact.part !== "") {
    return `${contact.part} scrapes`;
  }

  return wheels > 0 ? `${wheels} of 3 wheels on the ground` : "flying";
};

/** How fast and how high it is, and what it stands on. */
const describe = (model: FlightModelHandle) => {
  const knots = model.read("airspeed") * KNOTS_PER_METER_PER_SECOND;
  // Its mass is 2.4 m up as it stands
  const height = Math.max(model.read("height") - 2.4, 0);

  return [
    `${Math.round(knots)} kt`,
    `${height.toFixed(height < 20 ? 1 : 0)} m`,
    describeContact(model),
  ].join(" · ");
};

/** The fighter from the runway into the air and back, on its own wheels. */
const TakeOffAndLand: FC = () => {
  const flight = useNewFlight({});
  const pilot = useRef<Partial<PilotInput>>({ gear: 1, throttle: 0 });
  const model = useRef<FlightModelHandle>(null);
  const line = useRef<HTMLSpanElement>(null);
  const [choices, change] = useSettings(RUNWAY_CHOICES);

  useReadout(line, () => (model.current ? describe(model.current) : undefined));

  return (
    <FlightStage
      flight={flight}
      camera={[-14, 6, 2824]}
      target={[0, 2.4, 2800]}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <RunwayControls pilot={pilot} choices={choices} change={change} />
          <Note line={line} />
        </>
      }
    >
      <RunwayFighter
        pilot={pilot}
        model={model}
        start={choices.start}
        isWet={choices.isWet}
      />
    </FlightStage>
  );
};

export default TakeOffAndLand;
