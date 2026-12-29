---
title: Introduction
description: "What @aeronautic/flight-model works out, from what, and what it needs."
---

`@aeronautic/flight-model` flies an aircraft from its own 3D model and its own
engines. It draws nothing: it moves the aircraft, and writes the
[shared flight](../../../core/guides/one-flight/) that the plumes, the vapour,
the trails and the control surfaces already read.

- **Lift, drag and moments** come from the shape. The wing station by station,
  the tail, the fins, the body and the control surfaces are measured off the
  model.
- **Thrust** comes from the exhaust. The engine is described by the same settings
  the afterburner draws, so the plume you see is the thrust that pushes, its
  mixture included.
- **Propellers and helicopters**: blades driven by an engine's power, with their
  torque, a governor, and a helicopter's lever, stick and pedals.
- **Thrust vectoring** turns the aircraft. The push acts at each nozzle, along
  where it points.
- **Slower and faster than sound**, with the drag rise between, the lift moving
  aft and the leading-edge vortices going.
- **On six axes**, in fixed steps, on the page's thread or in a worker.

You give what a shape can't show: the mass, where it is centred, and the
engines. Everything else is measured or estimated, and can be given instead.

It is textbook aerodynamics, not CFD. Expect a believable aircraft of the right
weight and power, not a certified one: see
[what it leaves out](../../how-it-works/what-it-leaves-out/).

Next, [install it](../installation/).
