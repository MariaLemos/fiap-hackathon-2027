const { failedDependencies } = require('./check-ci-results.cjs');
const allSuccess = () => Object.fromEntries(['docs', 'preflight', 'workspace', 'native-unit', 'database', 'android'].map((key) => [key, { result: 'success' }]));

test('aggregate passes only when all expected jobs succeed', () => {
  expect(failedDependencies(allSuccess())).toEqual([]);
});
test.each(['failure', 'cancelled', 'skipped', 'neutral'])('aggregate rejects %s dependency', (result) => {
  const needs = allSuccess();
  needs.database.result = result;
  expect(failedDependencies(needs)).toEqual(['database: ' + result]);
});
test('aggregate rejects a missing dependency', () => {
  const needs = allSuccess();
  delete needs['native-unit'];
  expect(failedDependencies(needs)).toEqual(['native-unit: missing']);
});
test('aggregate rejects unexpected dependency and invalid payload', () => {
  expect(failedDependencies({ ...allSuccess(), extra: { result: 'success' } })).toEqual(['extra: unexpected dependency']);
  expect(failedDependencies(null)).toEqual(['invalid needs payload']);
});

test.each(['failure', 'cancelled', 'skipped', 'neutral'])('Android %s cannot pass required CI', (result) => {
  const needs = allSuccess();
  needs.android.result = result;
  expect(failedDependencies(needs)).toEqual(['android: ' + result]);
});
test('missing Android or preflight result cannot pass required CI', () => {
  const needs = allSuccess();
  delete needs.android;
  delete needs.preflight;
  expect(failedDependencies(needs)).toEqual(['preflight: missing', 'android: missing']);
});
