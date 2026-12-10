#!/usr/bin/env node
/**
 * Smoke test for the published package.
 *
 * Packs the repo with `npm pack`, installs the resulting tarball into a throwaway
 * consumer project, then imports the library from both an ESM and a CJS entry point
 * and type-checks both declaration files. This is the only check that exercises the
 * package as a real consumer would install it, rather than importing source files
 * directly, so it catches export-map and build-output mistakes that `vitest` never
 * sees. Cache behavior is the test suite's job; the entry points construct a cache
 * over a stub adapter and need no Redis server.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function log(message) {
  process.stdout.write(`[consumer-test] ${message}\n`);
}

/** Constructs a cache through the entry point under test, once for the ESM and once for the CJS build. */
const CHECK_SOURCE = [
  'function checkEntryPoint({ createFencedCache, FencedCache }, label) {',
  '  const redis = {',
  "    eval: () => Promise.reject(new Error('the consumer test has no Redis server')),",
  '    scanIterator: async function* () {},',
  '  };',
  "  const cache = createFencedCache({ redis, namespace: 'consumer-test' });",
  '  if (!(cache instanceof FencedCache)) {',
  "    throw new Error('[' + label + '] createFencedCache must return a FencedCache');",
  '  }',
  "  process.stdout.write('[' + label + '] ok\\n');",
  '}',
].join('\n');

const ESM_TEST_SOURCE = `${CHECK_SOURCE}

import * as cacheFence from 'cache-fence';

checkEntryPoint(cacheFence, 'esm');
`;

const CJS_TEST_SOURCE = `${CHECK_SOURCE}

checkEntryPoint(require('cache-fence'), 'cjs');
`;

const TYPES_TEST_SOURCE = `import {
  createFencedCache,
  type FencedCacheResult,
  type GenerationToken,
  type RedisCommands,
} from 'cache-fence';

export async function consume(redis: RedisCommands): Promise<FencedCacheResult<string>> {
  const cache = createFencedCache({ redis, namespace: 'typed-consumer' });
  const generation: GenerationToken = await cache.generation();
  const rotated: GenerationToken = await cache.bumpGeneration();
  const accepted: boolean = await cache.setIfGeneration('key', 'value', generation, { ttlMs: 1000 });
  const value: string = await cache.getOrCompute('key', async () => 'value', { ttlMs: 1000 });
  const result = await cache.getOrComputeResult('key', async () => value, { ttlMs: 1000 });
  if (result.source === 'fresh' || result.source === 'stale') {
    const verified: GenerationToken = result.generation;
    const write: 'not-attempted' = result.write;
    void verified;
    void write;
  }
  void rotated;
  void accepted;
  return result;
}
`;

function checkTypes(consumerDir) {
  const files = ['consumer.mts', 'consumer.cts'];
  for (const file of files) writeFileSync(join(consumerDir, file), TYPES_TEST_SOURCE);
  log('checking the installed ESM and CJS type declarations...');
  run(
    join(repoRoot, 'node_modules', '.bin', 'tsc'),
    ['--noEmit', '--strict', '--target', 'ES2022', '--module', 'NodeNext', ...files],
    { cwd: consumerDir },
  );
}

function run(command, args, options) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
}

function packTarball(packDir) {
  log('packing the library with `npm pack`...');
  const output = run('npm', ['pack', '--pack-destination', packDir, '--json'], {
    cwd: repoRoot,
  });
  const [entry] = JSON.parse(output);
  if (entry === undefined || typeof entry.filename !== 'string') {
    throw new Error(`npm pack did not report a tarball filename, got: ${output}`);
  }
  const tarballPath = join(packDir, entry.filename);
  log(`packed ${entry.filename}`);
  return tarballPath;
}

function installTarball(consumerDir, tarballPath) {
  writeFileSync(
    join(consumerDir, 'package.json'),
    JSON.stringify(
      {
        name: 'cache-fence-consumer-test',
        version: '0.0.0',
        private: true,
      },
      null,
      2,
    ),
  );
  log('installing the tarball into a throwaway consumer project...');
  run('npm', ['install', '--no-audit', '--no-fund', tarballPath], { cwd: consumerDir });
}

function runCheck(consumerDir, fileName, source) {
  writeFileSync(join(consumerDir, fileName), source);
  log(`running ${fileName}...`);
  const output = run('node', [fileName], { cwd: consumerDir });
  process.stdout.write(output);
}

function main() {
  const workDir = mkdtempSync(join(tmpdir(), 'cache-fence-consumer-'));
  const packDir = join(workDir, 'pack');
  const consumerDir = join(workDir, 'consumer');
  mkdirSync(packDir, { recursive: true });
  mkdirSync(consumerDir, { recursive: true });

  try {
    const tarballPath = packTarball(packDir);
    installTarball(consumerDir, tarballPath);
    checkTypes(consumerDir);
    runCheck(consumerDir, 'esm-test.mjs', ESM_TEST_SOURCE);
    runCheck(consumerDir, 'cjs-test.cjs', CJS_TEST_SOURCE);
    log('all consumer checks passed.');
  } catch (error) {
    process.stderr.write('[consumer-test] FAILED: the package does not work as installed.\n');
    if (error && typeof error === 'object') {
      if ('stdout' in error && error.stdout) process.stderr.write(String(error.stdout));
      if ('stderr' in error && error.stderr) process.stderr.write(String(error.stderr));
    }
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

main();
