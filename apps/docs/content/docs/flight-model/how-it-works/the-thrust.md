---
title: The thrust
description: "Momentum, from the exhaust as the afterburner describes it."
---

A nozzle of area A passes ṁ = p A V / (R T), and pushes with ṁ V once the gas
is at the air's pressure. The size, the Mach number, the pressure, the
temperature and the gas are all in the afterburner's params.

## A rocket

The flow is its chamber's, so the thrust is ṁ V plus the exit's pressure over
the air's, and climbs as the air thins.

## A jet

The plume's params describe one moment: full reheat, standing at sea level.
From there:

- **Airflow** goes as δ₀/√θ₀, the pressure and temperature at the inlet with
  the ram in them.
- **Past θ₀ = 1** the turbine is at its limit. The fan slows and squeezes less.
- **Dry**, the same air leaves cooler, so slower. The nozzle closes for it, as
  the model's petals do.
- **At idle**, about a fifteenth of military thrust.
- **Ram drag**: the air came in at the aircraft's speed. Its momentum comes
  off, along the wind, not along the nozzle.

The docs' fighter's engine comes to 109 kN in reheat and 83 kN dry. A real one
of its class is rated nearer 118 and 71: give the
[rating](../../guides/engines-and-thrust/#meeting-a-rating) if it matters.
