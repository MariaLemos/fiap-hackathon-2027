type FontBinding = { family: string; face: Record<number, { normal: string }> };

/** Select names actually registered by each Expo target. */
export function brandFontBindingForPlatform(platform: string): FontBinding {
  if (platform === 'web') {
    return { family: 'Manrope, sans-serif', face: {} };
  }
  if (platform === 'android') {
    return {
      family: 'Manrope_400Regular',
      face: { 400: { normal: 'Manrope_400Regular' }, 700: { normal: 'Manrope_700Bold' } },
    };
  }
  if (platform === 'ios') {
    // Expo iOS registers the internal PostScript names, not Android file stems.
    // Tamagui 3.3.3 applies its face override to native (including iOS).
    return {
      family: 'Manrope',
      face: { 400: { normal: 'Manrope-Regular' }, 700: { normal: 'Manrope-Bold' } },
    };
  }
  return { family: 'Manrope', face: {} };
}
