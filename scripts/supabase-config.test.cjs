const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const vm = require('node:vm');
const ts = createRequire(path.join(__dirname, '../apps/web/package.json'))('typescript');
const source = fs.readFileSync(path.join(__dirname, '../packages/infrastructure/src/supabase-config.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const moduleExports = {};
vm.runInNewContext(compiled.outputText, { exports: moduleExports, URL });
const resolve = moduleExports.resolveSupabaseConfig;

const jwt = (role) => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ role })).toString('base64url'), 'signature'].join('.');
const pub = 'sb_publishable_synthetic-test';
test.each(['http://127.0.0.1:54321', 'http://10.0.2.2:54321', 'https://demo.example.com'])('accepts explicit public config for %s', url => {
  expect(resolve(url, pub)).toEqual({ ok: true, config: { url, publishableKey: pub } });
});
test('accepts legacy anon key but rejects privileged roles', () => {
  expect(resolve('http://localhost:54321', jwt('anon')).ok).toBe(true);
  for (const key of [jwt('service_role'), jwt('authenticated'), 'sb_secret_SYNTHETIC', 'malformed']) {
    expect(resolve('http://localhost:54321', key)).toEqual({ ok: false, reason: 'invalid-public-key' });
  }
});
test.each(['http://example.com', 'ftp://127.0.0.1', 'https://user:secret@example.com', 'https://example.com/path', 'https://example.com/?q=private', 'invalid'])('rejects unsafe URL %s', url => {
  expect(resolve(url, pub)).toEqual({ ok: false, reason: 'invalid-url' });
});
test('missing config fails safely without leaking input', () => {
  expect(resolve(undefined, pub)).toEqual({ ok: false, reason: 'missing' });
  expect(resolve('https://example.com', '')).toEqual({ ok: false, reason: 'missing' });
});
