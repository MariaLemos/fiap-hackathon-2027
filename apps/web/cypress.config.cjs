const { defineConfig } = require('cypress');
const path = require('node:path');
const webpack = require('webpack');
const { spawnSync } = require('node:child_process');

module.exports = defineConfig({
  video: false,
  screenshotOnRunFailure: true,
  e2e: {
    // Keep both test modes' screenshots in the single CI upload parent.
    screenshotsFolder: 'cypress/screenshots/e2e',
    baseUrl: 'http://127.0.0.1:3000',
    setupNodeEvents(on) {
      const b05Phases=new Set([
        'synthetic-initial-visit',
        'synthetic-initial-loaded',
        'synthetic-initial-clean',
        'synthetic-history-visit',
        'synthetic-history-loaded',
        'synthetic-history-fragments',
        'synthetic-history-back',
        'synthetic-history-done',
        'synthetic-fallback-visit',
        'synthetic-fallback-loaded',
        'synthetic-fallback-back',
        'synthetic-fallback-done',
        'synthetic-blocked-visit',
        'synthetic-blocked-loaded',
        'synthetic-blocked-retry',
        'synthetic-blocked-done',
        'synthetic-blocked-fallback-visit',
        'synthetic-blocked-fallback-loaded',
        'synthetic-blocked-fallback-token-a',
        'synthetic-blocked-fallback-token-b',
        'synthetic-blocked-fallback-token-c',
        'synthetic-blocked-fallback-retry',
        'synthetic-blocked-fallback-done',
        'real-accounts',
        'real-invite',
        'real-wrong-account',
        'real-invalid-form',
        'real-accept',
        'real-permissions',
        'real-done',
      ]);
      on('task', {
        b05Phase(name) {
          if(!b05Phases.has(name)) throw new Error('Unknown B05 phase');
          console.log('[B05 phase] '+name);
          return null;
        },
        b10CompletionFixture(input) {
          const result=spawnSync('python3',['supabase/b10-ui-fixtures.py'],{
            cwd:path.resolve(__dirname,'../..'),input:JSON.stringify(input),encoding:'utf8',timeout:45000,maxBuffer:65536,
            env:{...process.env,CRESCEDIA_B04_LOCAL_FIXTURE:'1'},
          });
          if(result.status!==0)throw new Error('B10 local fixture failed');
          const output=JSON.parse(result.stdout);
          if(!output.ok)throw new Error('B10 local fixture rejected');
          return output;
        },
        b08GuidedFixture(input) {
          const result=spawnSync('python3',['supabase/b08-ui-fixtures.py'],{
            cwd:path.resolve(__dirname,'../..'),input:JSON.stringify(input),encoding:'utf8',timeout:45000,maxBuffer:65536,
            env:{...process.env,CRESCEDIA_B04_LOCAL_FIXTURE:'1'},
          });
          if(result.status!==0)throw new Error('B08 local fixture failed');
          const output=JSON.parse(result.stdout);
          if(!output.ok)throw new Error('B08 local fixture rejected');
          return output;
        },
        b07RoutineFixture(input) {
          const result=spawnSync('python3',['supabase/b07-ui-fixtures.py'],{
            cwd:path.resolve(__dirname,'../..'),input:JSON.stringify(input),encoding:'utf8',timeout:45000,maxBuffer:65536,
            env:{...process.env,CRESCEDIA_B04_LOCAL_FIXTURE:'1'},
          });
          if(result.status!==0)throw new Error('B07 local fixture failed');
          const output=JSON.parse(result.stdout);
          if(!output.ok)throw new Error('B07 local fixture rejected');
          return output;
        },
        b05InviteFixture(input) {
          const result=spawnSync('python3',['supabase/b05-ui-fixtures.py'],{
            cwd:path.resolve(__dirname,'../..'),input:JSON.stringify(input),encoding:'utf8',timeout:45000,maxBuffer:65536,
            env:{...process.env,CRESCEDIA_B04_LOCAL_FIXTURE:'1'},
          });
          if(result.status!==0) throw new Error('B05 local fixture operation failed');
          const output=JSON.parse(result.stdout);
          if(!output.ok) throw new Error('B05 local fixture rejected');
          return output;
        },
        b04Fixture(input) {
          const result = spawnSync('python3', ['supabase/b04-ui-fixtures.py'], {
            cwd: path.resolve(__dirname, '../..'), input: JSON.stringify(input), encoding: 'utf8',
            timeout: 45000, maxBuffer: 65536, env: { ...process.env, CRESCEDIA_B04_LOCAL_FIXTURE: '1' },
          });
          if (result.status !== 0) {
            let code;
            try { code=JSON.parse(result.stdout).error; } catch {}
            const allowed=['fixture_calendar_invalid','fixture_calendar_unsafe','fixture_calendar_mismatch','fixture_calendar_expired'];
            throw new Error(allowed.includes(code)?code:'B04 local fixture operation failed');
          }
          const output = JSON.parse(result.stdout);
          if (!output.ok) throw new Error('B04 local fixture rejected');
          return output;
        },
      });
    },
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
