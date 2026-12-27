import { defaultConfig } from '@tamagui/config/v6';
import { createTamagui } from 'tamagui';

export const tamaguiConfig = createTamagui(defaultConfig);
type AppConfig = typeof tamaguiConfig;

declare module 'tamagui' {
  interface TamaguiCustomConfig extends AppConfig {}
}
