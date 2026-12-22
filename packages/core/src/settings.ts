/**
 * The settings of one kind, with the ones left out at their defaults.
 * @param defaults Every setting of that kind
 * @param settings What was given, of any kind
 * @returns A new object with the defaults' keys, and no others
 * @internal
 */
export const takeSettings = <Settings extends object>(
  defaults: Settings,
  settings: Partial<Settings>,
): Settings =>
  Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [
      key,
      settings[key as keyof Settings] ?? value,
    ]),
  ) as Settings;

/**
 * The settings among a class's options, or among a component's props.
 * @param defaults Every setting
 * @param given The options
 * @returns A new object with the ones given
 * @internal
 */
export const pickSettings = <Settings extends object>(
  defaults: Settings,
  given: Partial<Settings>,
): Partial<Settings> =>
  Object.fromEntries(
    Object.entries(given).filter(([key]) => key in defaults),
  ) as Partial<Settings>;
