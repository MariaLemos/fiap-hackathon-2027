const { failedDependencies } = require('./check-ci-results.cjs');
const allSuccess = () => Object.fromEntries(['docs', 'workspace', 'native-unit', 'database'].map((key) => [key, { result: 'success' }]));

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
