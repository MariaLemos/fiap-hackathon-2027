const { defineConfig } = require('cypress');
const path = require('node:path');
const webpack = require('webpack');

module.exports = defineConfig({
  video: false,
  screenshotOnRunFailure: true,
  e2e: {
    // Keep both test modes' screenshots in the single CI upload parent.
    screenshotsFolder: 'cypress/screenshots/e2e',
    baseUrl: 'http://127.0.0.1:3000',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
  },
  component: {
    screenshotsFolder: 'cypress/screenshots/component',
    devServer: {
      framework: 'react',
      bundler: 'webpack',
      webpackConfig: {
        // Tamagui expects browser-target constants to be replaced by the bundler,
        // as Next does for its Web build. Never inject runner environment variables.
        plugins: [new webpack.DefinePlugin({
          'process.env': JSON.stringify({ NODE_ENV: 'development', TAMAGUI_TARGET: 'web', TEST_NATIVE_PLATFORM: 'web', TAMAGUI_DYNAMIC_COLOR_IOS: '0' }),
        })],
        resolve: {
          extensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
          alias: {
            'react-native$': 'react-native-web',
            'react$': require.resolve('react'),
            'react-dom$': require.resolve('react-dom'),
          },
          modules: [path.join(__dirname, 'node_modules'), 'node_modules'],
        },
        module: {
          rules: [{
            test: /\.tsx?$/,
            exclude: /node_modules/,
            use: {
              loader: require.resolve('ts-loader'),
              options: { transpileOnly: true, compilerOptions: { jsx: 'react-jsx', noEmit: false } },
            },
          }],
        },
      },
    },
    specPattern: 'cypress/component/**/*.cy.tsx',
    supportFile: false,
    indexHtmlFile: 'cypress/support/component-index.html',
  },
});
