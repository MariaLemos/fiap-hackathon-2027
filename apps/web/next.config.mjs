/** @type {import('next').NextConfig} */
const config = {
  async headers() { return [{source:'/convite',headers:[{key:'Referrer-Policy',value:'no-referrer'}]}]; },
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
