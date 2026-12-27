const fs = require('node:fs');
const path = require('node:path');
const { builtinModules, createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
// The Web workspace pins the shared TypeScript version; use its explicit
// dependency rather than relying on an accidentally hoisted package.
const ts = createRequire(path.join(root, 'apps/web/package.json'))('typescript');

const workspaceLayers = {
  'packages/core': 'core',
  'packages/infrastructure': 'infrastructure',
  'packages/ui': 'ui',
  'packages/presentation': 'presentation',
  'apps/web': 'web',
  'apps/mobile': 'mobile',
};
const permitted = {
  core: ['core'],
  infrastructure: ['infrastructure', 'core'],
  ui: ['ui'],
  presentation: ['presentation', 'core', 'ui'],
  web: ['web', 'core', 'infrastructure', 'presentation', 'ui'],
  mobile: ['mobile', 'core', 'infrastructure', 'presentation', 'ui'],
};
const builtins = new Set(builtinModules);
const platformSpecific = /^(next|react-native|react-native-web|expo|expo-router|@react-native\/[^/]+|expo-[^/]+)(\/|$)/;
const backend = /^(@supabase\/[^/]+|supabase)(\/|$)/;
const visualOrState = /^(react|react-dom|tamagui|@tamagui\/[^/]+|@tanstack\/[^/]+|zustand|@hookform\/[^/]+|react-hook-form)(\/|$)/;
const router = /^(next|expo-router|@react-navigation\/[^/]+)(\/|$)/;

function layerFor(file) {
  const normalized = file.split(path.sep).join('/');
  for (const [dir, layer] of Object.entries(workspaceLayers)) {
    if (normalized === dir || normalized.startsWith(dir + '/')) return layer;
  }
  return undefined;
}

function inspectSpecifier(source, specifier) {
  const origin = layerFor(source);
  if (!origin) return undefined;
  const workspaceMatch = /^@hackathon\/([^/]+)(\/|$)/.exec(specifier);
  const relative = specifier.startsWith('.') || specifier.startsWith('/');
  const targetPath = relative ? path.normalize(path.join(path.dirname(source), specifier)) : undefined;
  const target = workspaceMatch ? workspaceMatch[1] : targetPath && layerFor(targetPath);
  if (workspaceMatch && !Object.values(workspaceLayers).includes(target)) return 'unknown internal package';
  if (target && !permitted[origin].includes(target)) return origin + ' cannot depend on ' + target;
  if (relative && !target) return 'relative import outside a declared workspace';
  if (relative && origin === 'core' && /\/domain\//.test(source) && /\/application\//.test(targetPath)) return 'domain cannot depend on application';
  if (origin === 'core' && (platformSpecific.test(specifier) || backend.test(specifier) || visualOrState.test(specifier) ||
    router.test(specifier) || builtins.has(specifier) || specifier.startsWith('node:'))) return 'core must remain independent of frameworks and platform APIs';
  if (origin === 'presentation' && (platformSpecific.test(specifier) || router.test(specifier) || backend.test(specifier))) return 'presentation must use universal UI and ports, not platform or backend SDKs';
  if (origin === 'ui' && (router.test(specifier) || backend.test(specifier))) return 'UI cannot directly depend on routing or backend SDKs';
  return undefined;
}

function inspectSource(file, source) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const findings = [];
  function report(node, literal) {
    if (!literal || !ts.isStringLiteralLike(literal)) {
      if (layerFor(file) === 'core') findings.push(file + ': nonliteral module reference in core');
      return;
    }
    const reason = inspectSpecifier(file, literal.text);
    if (reason) {
      const { line } = ast.getLineAndCharacterOfPosition(node.getStart(ast));
      findings.push(file + ':' + (line + 1) + ': ' + literal.text + ' — ' + reason);
    }
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) report(node, node.moduleSpecifier);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      report(node, node.moduleReference.expression);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      report(node, node.argument.literal);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      report(node, node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return findings;
}

function collect(dir) {
  const ignored = new Set(['node_modules', '.next', '.expo', 'dist', 'build', 'coverage', 'android', 'ios']);
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (ignored.has(entry.name)) return [];
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) return collect(name);
    if (entry.isFile() && /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/.test(entry.name) && entry.name !== 'next-env.d.ts') return [name];
    return [];
  });
}

function checkRepository() {
  let findings = [];
  for (const dir of Object.keys(workspaceLayers)) {
    const absoluteDir = path.join(root, dir);
    const manifest = JSON.parse(fs.readFileSync(path.join(absoluteDir, 'package.json'), 'utf8'));
    for (const category of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      for (const specifier of Object.keys(manifest[category] ?? {})) {
        const reason = inspectSpecifier(dir + '/package.json', specifier);
        if (reason) findings.push(dir + '/package.json: ' + category + ': ' + specifier + ' — ' + reason);
      }
    }
    for (const file of collect(absoluteDir)) {
      findings = findings.concat(inspectSource(path.relative(root, file), fs.readFileSync(file, 'utf8')));
    }
  }
  return findings;
}

if (require.main === module) {
  const findings = checkRepository();
  if (findings.length) {
    console.error(findings.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Architecture boundaries verified across workspace manifests and source files.');
  }
}

module.exports = { inspectSpecifier, inspectSource, checkRepository };
