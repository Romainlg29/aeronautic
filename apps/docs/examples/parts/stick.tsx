import type { PilotInput } from "@aeronautic/flight-model";
import {
  type FC,
  type PointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
} from "react";
import { isTyping } from "../shared/is-typing";

const KNOB_TRAVEL_PIXELS = 36;

/**
 * A key is all or nothing. All of the roll is past upright in half a second,
 * and a pull from there goes into the ground; this much stops at a steep turn.
 */
const KEY_ROLL = 0.3;

/** What each key pushes, and which way. */
const KEYS = new Map<string, [axis: "pitch" | "roll" | "yaw", push: number]>([
  ["s", ["pitch", 1]],
  ["w", ["pitch", -1]],
  ["d", ["roll", KEY_ROLL]],
  ["a", ["roll", -KEY_ROLL]],
  ["e", ["yaw", 1]],
  ["q", ["yaw", -1]],
]);

/** Where a point is along a side of the stick's box, -1 to 1. */
const alongSide = (at: number, from: number, size: number) =>
  Math.max(-1, Math.min(1, ((at - from) / size) * 2 - 1));

/**
 * The stick: dragged, or W A S D and Q E wherever the focus is. It centres
 * when it is let go.
 */
export const Stick: FC<{ pilot: RefObject<Partial<PilotInput>> }> = ({
  pilot,
}) => {
  const knob = useRef<HTMLSpanElement>(null);

  const push = (input: Partial<PilotInput>) => {
    Object.assign(pilot.current, input);

    const { roll = 0, pitch = 0 } = pilot.current;

    if (knob.current) {
      knob.current.style.translate = `${roll * KNOB_TRAVEL_PIXELS}px ${pitch * KNOB_TRAVEL_PIXELS}px`;
    }
  };

  const drag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;

    const box = event.currentTarget.getBoundingClientRect();

    push({
      roll: alongSide(event.clientX, box.left, box.width),
      // Pulled down is pulled back: nose up
      pitch: alongSide(event.clientY, box.top, box.height),
    });
  };

  const center = () => push({ roll: 0, pitch: 0, yaw: 0 });

  const press = useEffectEvent((event: KeyboardEvent) => {
    const bound = KEYS.get(event.key.toLowerCase());

    if (!bound || event.ctrlKey || event.metaKey || event.altKey) return;

    const [axis, value] = bound;
    const isDown = event.type === "keydown";

    if (isDown && isTyping(event)) return;

    event.preventDefault();
    push({ [axis]: isDown ? value : 0 });
  });
  const letGo = useEffectEvent(center);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => press(event);
    const onBlur = () => letGo();

    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <button
      type="button"
      className="example-stick"
      aria-label="Stick: drag it, or W A S D for pitch and roll, Q E for the pedals"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag(event);
      }}
      onPointerMove={drag}
      onPointerUp={center}
      onPointerCancel={center}
    >
      <span ref={knob} />
    </button>
  );
};
