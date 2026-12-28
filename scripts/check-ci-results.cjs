const required = ['docs', 'preflight', 'workspace', 'native-unit', 'database', 'android'];

function failedDependencies(needs) {
  if (!needs || typeof needs !== 'object' || Array.isArray(needs)) return ['invalid needs payload'];
  const missingOrFailed = required
    .filter((job) => needs[job]?.result !== 'success')
    .map((job) => job + ': ' + (needs[job]?.result ?? 'missing'));
  const unexpected = Object.keys(needs).filter((job) => !required.includes(job));
  return [...missingOrFailed, ...unexpected.map((job) => job + ': unexpected dependency')];
}

if (require.main === module) {
  try {
    const failures = failedDependencies(JSON.parse(process.env.CI_NEEDS));
    if (failures.length) {
      console.error(failures.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('All mandatory PR dependencies completed successfully.');
    }
  } catch (error) {
    console.error('Missing or invalid CI_NEEDS:', error.message);
    process.exitCode = 1;
  }
}

module.exports = { failedDependencies };
