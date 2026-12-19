import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const { name } = JSON.parse(readFileSync('dist-pkg/package.json', 'utf8')) as { name: string };
const scratch = mkdtempSync(join(resolve('.cache'), 'package-browser-smoke-'));
const consumer = join(scratch, 'example');

try {
  // Use the exact tarball already verified by the Node consumer.
  execFileSync(process.execPath, ['scripts/package-smoke.ts'], {
    env: { ...process.env, PACKAGE_TARBALL_DIR: scratch },
    stdio: 'inherit',
  });
  const tarball = readdirSync(scratch).find((file) => file.endsWith('.tgz'));
  assert.ok(tarball, 'Expected a tarball from the Node smoke check');

  cpSync('examples/react-vite', consumer, {
    recursive: true,
    filter: (path) =>
      !['node_modules', 'dist', 'public/vehicle-data', 'test-results', 'playwright-report'].some(
        (generated) => resolve(path) === resolve('examples/react-vite', generated),
      ),
  });
  const run = (...args: string[]) => execFileSync(npm, args, { cwd: consumer, stdio: 'inherit' });
  run('ci', '--ignore-scripts', '--no-audit', '--no-fund');
  run('install', '--no-save', '--ignore-scripts', '--no-audit', '--no-fund', join(scratch, tarball));

  // Release planning can stage the package under a different npm name.
  if (name !== 'fi-vehicle-catalog') {
    for (const file of ['scripts/copy-data.mjs', 'src/VehiclePicker.tsx']) {
      const path = join(consumer, file);
      writeFileSync(path, readFileSync(path, 'utf8').replace('fi-vehicle-catalog', name));
    }
  }
  assert.equal(readFileSync(join(consumer, 'node_modules', name, 'data-manifest.json'), 'utf8'), readFileSync('dist-pkg/data-manifest.json', 'utf8'));

  run('run', 'typecheck');
  run('run', 'build', '--', '--base', '/shop/');
  const systemDeps = process.argv.includes('--with-deps') ? ['--with-deps'] : [];
  run('exec', '--', 'playwright', 'install', ...systemDeps, '--only-shell', 'chromium');
  run('run', 'test:browser');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
