const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, '.test-out');
const tscBin = path.join(rootDir, 'node_modules', 'typescript', 'bin', 'tsc');

if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}

execFileSync(process.execPath, [tscBin, '-p', path.join(rootDir, 'tsconfig.test.json')], {
  stdio: 'inherit',
});

// Resolve "@/..." path aliases inside compiled CommonJS test files
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (typeof request === 'string' && request.startsWith('@/')) {
    const mapped = path.join(outDir, request.slice(2));
    return origResolve.call(this, mapped, parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};

// Execute tests via node:test runner in-process or child with preload
const preloadPath = path.join(outDir, '_alias_preload.js');
fs.writeFileSync(
  preloadPath,
  `const Module = require('node:module');
const path = require('node:path');
const outDir = ${JSON.stringify(outDir)};
const orig = Module._resolveFilename;
Module._resolveFilename = function (req, parent, isMain, opts) {
  if (typeof req === 'string' && req.startsWith('@/')) {
    return orig.call(this, path.join(outDir, req.slice(2)), parent, isMain, opts);
  }
  return orig.call(this, req, parent, isMain, opts);
};
`,
  'utf8'
);

let exitCode = 0;
try {
  execFileSync(
    process.execPath,
    [
      '--require',
      preloadPath,
      '--test',
      ...fs.readdirSync(path.join(outDir, '__tests__'))
        .filter(name => name.endsWith('.test.js'))
        .map(name => path.join(outDir, '__tests__', name)),
    ],
    { stdio: 'inherit' }
  );
} catch (err) {
  exitCode = typeof err.status === 'number' ? err.status : 1;
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}

process.exit(exitCode);
