//! How hot an aircraft is as it flies. The twin of `infraredHeat` in `@aeronautic/core`,
//! operation for operation, in 64 bits as the page's numbers are.

/// How much of the air's speed a turbulent boundary layer turns back into heat, the cube
/// root of air's Prandtl number, times (γ - 1) / 2.
const RECOVERY: f64 = 0.89 * 0.2;

/// As `packages/core/src/reheat.ts` has them.
const THROTTLE_MAX: f64 = 1.1;
const REHEAT_DETENT: f64 = 1.0;
const REHEAT_LIGHT_OFF: f64 = 0.03;
const REHEAT_FIRST_ZONE: f64 = 0.35;

/// How hot the parts of an aircraft are, in kelvin, and how its engines burn.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Heat {
    pub skin_kelvin: f32,
    /// What is behind the aircraft as a seeker sees it. Near 0 is a clear sky from below
    pub background_kelvin: f32,
    /// What is seen up the nozzles
    pub engine_kelvin: f32,
    /// The gas as it leaves
    pub exhaust_kelvin: f32,
    /// How much of the burner is lit, 0 to 1
    pub reheat: f32,
    /// The air's pressure over sea level's: a thinner exhaust shines less
    pub pressure_ratio: f32,
}

/// An engine's temperatures, by the names of `@aeronautic/afterburner`'s settings.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Engine {
    /// The gas as it leaves at full dry thrust
    pub dry_temperature_kelvin: f64,
    /// The gas as it leaves at full reheat. The same as the above without a burner
    pub exit_temperature_kelvin: f64,
    /// How far above the air's its temperature is at idle, as a share of full dry thrust's
    pub idle_temperature: f64,
}

impl Default for Engine {
    /// A low-bypass turbofan's.
    fn default() -> Self {
        Self { dry_temperature_kelvin: 750.0, exit_temperature_kelvin: 1500.0, idle_temperature: 0.4 }
    }
}

/// How an aircraft flies, as far as its heat goes.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Flying {
    pub mach: f64,
    pub air_kelvin: f64,
    /// The air's pressure over sea level's
    pub pressure_ratio: f64,
    /// 0 at idle, 1 at full dry thrust, 1.1 at full reheat
    pub throttle: f64,
}

impl Flying {
    /// How hot it is, once it has flown so for a minute.
    pub fn heat(&self, engine: &Engine) -> Heat {
        let Self { mach, air_kelvin, pressure_ratio, throttle } = *self;
        let Engine { dry_temperature_kelvin, exit_temperature_kelvin, idle_temperature } = *engine;
        let setting = throttle.clamp(0.0, 1.0);
        let share = idle_temperature + (1.0 - idle_temperature) * setting;
        let dry = air_kelvin + (dry_temperature_kelvin - air_kelvin) * share;
        let reheat = reheat_share(throttle.clamp(0.0, THROTTLE_MAX));

        Heat {
            skin_kelvin: (air_kelvin * (1.0 + RECOVERY * mach * mach)) as f32,
            background_kelvin: air_kelvin as f32,
            engine_kelvin: dry as f32,
            exhaust_kelvin: (dry + (exit_temperature_kelvin - dry) * reheat) as f32,
            reheat: reheat as f32,
            pressure_ratio: pressure_ratio as f32,
        }
    }
}

fn reheat_share(throttle: f64) -> f64 {
    let lit = smoothstep(REHEAT_DETENT, REHEAT_DETENT + REHEAT_LIGHT_OFF, throttle);
    let staged = smoothstep(REHEAT_DETENT, THROTTLE_MAX, throttle);

    lit * (REHEAT_FIRST_ZONE + (1.0 - REHEAT_FIRST_ZONE) * staged)
}

fn smoothstep(low: f64, high: f64, value: f64) -> f64 {
    let share = ((value - low) / (high - low)).clamp(0.0, 1.0);

    share * share * (3.0 - 2.0 * share)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn heats_the_skin_by_its_speed_and_the_gas_by_the_throttle() {
        let flying = Flying { mach: 1.8, air_kelvin: 249.2, pressure_ratio: 0.466, throttle: 1.0 };
        let dry = flying.heat(&Engine::default());
        let lit = Flying { throttle: 1.1, ..flying }.heat(&Engine::default());

        // Bhatt and Mahulikar's skin at Mach 1.8 and 6 km is about 395 K
        assert!((dry.skin_kelvin - 395.0).abs() < 5.0, "{dry:?}");
        assert_eq!((dry.exhaust_kelvin, dry.reheat), (750.0, 0.0));
        assert_eq!((lit.exhaust_kelvin, lit.reheat, lit.engine_kelvin), (1500.0, 1.0, 750.0));
    }
}
