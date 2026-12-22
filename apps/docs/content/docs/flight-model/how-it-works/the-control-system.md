---
title: The control system
description: "How a stick becomes surfaces and nozzles."
---

Each step it:

1. Turns the stick into a wanted g and roll rate, and the pedals into a slip.
2. Turns the g into an angle of attack, held within the limits, and that into a
   turn. It never closes on an angle faster than the controls can stop it.
3. Works out the moment that turn takes, less what the air is already doing.
4. Moves each control by what is missing, over how much that control turns the
   aircraft now.

"How much it turns it now" is found by moving it a little, in the model, and
seeing: the surfaces and the nozzles together. So nothing decides when to use
the nozzles. Slow, the surfaces do little, the command grows, and the nozzles go
further with it. Fast, they barely move.

The surfaces and nozzles go no faster than their actuators, and the engines take
their time. What is written to the flight is where they have got to.

## Steps

240 a second by default, whatever the frame rate: the turn, then the attitude;
the speed, then the place. What is drawn is between the last two.
