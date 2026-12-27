const expoPreset = require('jest-expo/jest-preset.js');

module.exports = {
  ...expoPreset,
  testMatch: ['<rootDir>/__tests__/**/*.test.jsx'],
  watchman: false,
  passWithNoTests: false,
  // Tamagui 3.3.3 uses .mjs for its style grammar. The pinned Expo
  // preset already supplies babel-jest for JS/TS; apply that same
  // transformer to ESM .mjs rather than mocking the design system.
  transform: {
    ...expoPreset.transform,
    '\\.mjs$': expoPreset.transform['\\.[jt]sx?$'],
  },
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@react-navigation/.*|expo-router|tamagui|@tamagui/.*|react-native-svg|@unimodules/.*))',
  ],
};
