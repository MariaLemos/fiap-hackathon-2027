const { test } = require('node:test');
const assert = require('node:assert/strict');
const { inspectSpecifier, inspectSource, checkRepository } = require('./check-boundaries.cjs');

const core = 'packages/core/src/tasks/domain/task.ts';
const presentation = 'packages/presentation/src/screen.tsx';
for (const name of ['next/navigation', 'react-native', 'expo-router', '@supabase/supabase-js', 'react', '@tanstack/react-query', 'zustand', 'node:fs', '@hackathon/ui', '@hackathon/infrastructure']) {
  test('rejects forbidden core import: ' + name, () => assert.ok(inspectSpecifier(core, name)));
}
for (const name of ['@hackathon/infrastructure', '@supabase/supabase-js', 'next/navigation', 'expo-router']) {
  test('rejects platform/backend import from presentation: ' + name, () => assert.ok(inspectSpecifier(presentation, name)));
}
test('permits expected dependency direction', () => {
  assert.equal(inspectSpecifier(presentation, '@hackathon/ui'), undefined);
  assert.equal(inspectSpecifier('packages/infrastructure/src/repository.ts', '@hackathon/core'), undefined);
  assert.equal(inspectSpecifier('apps/mobile/app/index.tsx', '@hackathon/presentation'), undefined);
  assert.equal(inspectSpecifier('packages/core/src/tasks/application/load.ts', '../domain/task'), undefined);
});
test('rejects cross-workspace relative import and reversed domain/application dependency', () => {
  assert.ok(inspectSpecifier('packages/core/src/rule.ts', '../../ui/src/index'));
  assert.ok(inspectSpecifier(core, '../application/service'));
});
for (const source of [
  "import type { A } from 'next';",
  "export { useState } from 'react';",
  "const result = require('react-native');",
  "const backend = import('@supabase/supabase-js');",
  "type UI = import('@hackathon/ui').ConnectionCardProps;",
  "import react = require('react');",
]) {
  test('rejects forbidden module reference: ' + source, () => assert.equal(inspectSource(core, source).length, 1));
}
test('checks actual repository sources and runtime manifests', () => assert.deepEqual(checkRepository(), []));
