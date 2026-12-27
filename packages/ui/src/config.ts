import { defaultConfig } from '@tamagui/config/v6';
import { createFont, createTamagui, isWeb } from 'tamagui';
import { Platform } from 'react-native';

// Use a named font token; the font files are registered by each platform.
const cresceDiaFont = createFont({
  ...defaultConfig.fonts.body,
  family: isWeb ? 'Manrope, sans-serif' : Platform.OS === 'android' ? 'Manrope_400Regular' : 'Manrope',
  // Expo links Android string-path fonts under their file stems.
  // Tamagui uses face names instead of relying on Android fontWeight.
  // The native iOS family name is Manrope (verified from both font files).
  face: {
    400: { normal: 'Manrope_400Regular' },
    700: { normal: 'Manrope_700Bold' },
  },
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
