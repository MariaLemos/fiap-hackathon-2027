// Only the ephemeral Android CI smoke may use HTTP on the emulator's host alias.
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const { promises: fs } = require('node:fs');
const path = require('node:path');

module.exports = function withLocalBackendSmoke(config) {
  const smoke = process.env.CRESCEDIA_LOCAL_BACKEND_SMOKE === '1';
  if (smoke && (process.env.GITHUB_ACTIONS !== 'true' || process.env.EXPO_PUBLIC_SUPABASE_URL !== 'http://10.0.2.2:54321')) {
    throw new Error('Local backend smoke requires isolated CI and Android emulator endpoint');
  }
  config = withAndroidManifest(config, cfg => {
    const application = cfg.modResults.manifest.application[0];
    if (smoke) {
      if (application.$['android:networkSecurityConfig'] && application.$['android:networkSecurityConfig'] !== '@xml/crescedia_smoke_network') {
        throw new Error('Unexpected existing network security configuration');
      }
      application.$['android:networkSecurityConfig'] = '@xml/crescedia_smoke_network';
      application.$['android:usesCleartextTraffic'] = 'false';
    } else if (application.$['android:networkSecurityConfig'] === '@xml/crescedia_smoke_network') {
      delete application.$['android:networkSecurityConfig'];
    }
    return cfg;
  });
  return withDangerousMod(config, ['android', async cfg => {
    const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    const target = path.join(dir, 'crescedia_smoke_network.xml');
    if (smoke) {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(target,
        '<network-security-config>\n  <base-config cleartextTrafficPermitted="false" />\n  <domain-config cleartextTrafficPermitted="true"><domain includeSubdomains="false">10.0.2.2</domain></domain-config>\n</network-security-config>\n');
    } else {
      await fs.rm(target, { force: true });
    }
    return cfg;
  }]);
};
