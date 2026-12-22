# How `@aeronautic/controls` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## The rig: every moving part on one model, and what drives each

The rig moves nothing by itself. Drives say what moves a part: a function of
the flight, registered for some parts, as `rig.drive({ kinds: ["rudder"],
from: (f, part) => ... })`. When several drives claim a part, the most
specific wins: one naming the part, then one naming its group, then one
naming its kind, a side making any of them more specific, the later one
winning a tie. A part no drive claims rests

Each part is an actuator, chasing its target at a rate a real one would, so
a stick slammed over moves the elevons over a third of a second rather than
in a frame. What the model animates with clips, its gear retracting or its
nozzles opening, is scrubbed through the clip rather than driven part by
part, so the doors and the legs keep the sequence they were authored with

Drives are resolved when they are added or removed, never in a frame.
Nothing is read unless the flight changed, and no frame allocates

## From the pilot's controls to where every part should be

A plain function of the flight, so it is the same in a test as in a frame.
The stick and the pedals are shares of full throw; each part takes its
share of them in its own positive sense, so a left elevon goes trailing
edge down for a roll right and its right twin up

## The parts of an aircraft, each a drive of its own

Each takes the parts of its kind and drives them from the flight the way a
fighter's do. Each is a small thing to add or leave out, to give a
different `from`, or to point at other parts with `parts` or `group`. A
`from` answers in the part's own terms: a share of its throw either side of
zero for the parts that deflect, a share of its travel for those that open
or extend, degrees for the leading-edge flaps. The options are read as they
are whenever the flight changes, so a function in them may be swapped in
place

## The rig, for React

`<Airframe>` makes one rig for a model and moves it in one frame callback,
after the `<FlightProvider>`'s. Each part inside it adds its drive when it
mounts and takes it away when it unmounts; its props are read in place
whenever the flight changes, so changing a `from` re-renders nothing and
re-registers nothing. Only a change of which parts it takes does

## Finding what moves on a model

Two ways, the first that answers wins. A rigged model says it outright: a
`CTRL_` node under a `HINGE_` node, its glTF extras giving the kind of
motion, the axis (always its local X), the limits, the pose it rests in and
which way is positive, as `trailing_edge_down` or `open`. A model with no
rig only has names, `Elevon_L` or `rudder.001`: the surface is found by its
name, its hinge is fitted to its geometry in the aircraft's frame, and a
pivot is put in above it so it turns about that hinge

Either way, a positive value moves a surface the way its kind says:
trailing edge down, leading edge down, trailing edge right, open, retract
