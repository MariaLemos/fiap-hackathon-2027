/** @type {import('next').NextConfig} */
const config = {
  transpilePackages: ['@hackathon/ui', '@hackathon/presentation', '@hackathon/infrastructure', 'tamagui', 'react-native-web'],
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      'react-native$': 'react-native-web',
    };
    return config;
  },
};
export default config;
