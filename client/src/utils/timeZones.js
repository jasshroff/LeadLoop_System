export const detectedZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** Select options. `current` is included because browsers list some zones under other names. */
export const timeZoneOptions = (current) =>
  [...new Set([current, 'UTC', ...Intl.supportedValuesOf('timeZone')])]
    .sort()
    .map((zone) => [zone, zone.replaceAll('_', ' ')]);
