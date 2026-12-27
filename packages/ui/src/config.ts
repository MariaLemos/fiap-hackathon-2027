import { defaultConfig } from '@tamagui/config/v6';
import { createFont, createTamagui, isWeb } from 'tamagui';

// Use a named font token; the font files are registered by each platform.
const cresceDiaFont = createFont({
  ...defaultConfig.fonts.body,
  family: isWeb ? 'Manrope, sans-serif' : 'Manrope',
  // Android's Expo font plugin registers a weighted XML family, and
  // the two iOS fonts share the font family Manrope.
  face: {},
});

export const tamaguiConfig = createTamagui({
  ...defaultConfig,
  fonts: { ...defaultConfig.fonts, brand: cresceDiaFont },
  settings: { ...defaultConfig.settings, onlyAllowShorthands: false },
});
type AppConfig = typeof tamaguiConfig;

declare module 'tamagui' {
  interface TamaguiCustomConfig extends AppConfig {}
}
