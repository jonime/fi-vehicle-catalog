import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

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
      !['node_modules', 'dist', 'test-results', 'playwright-report'].some((generated) => resolve(path) === resolve('examples/react-vite', generated)),
  });
  const run = (...args: string[]) => execFileSync(npm, args, { cwd: consumer, stdio: 'inherit' });
  run('ci', '--ignore-scripts', '--no-audit', '--no-fund');
  run('install', '--no-save', '--ignore-scripts', '--no-audit', '--no-fund', join(scratch, tarball));

  // Release planning can stage the package under a different npm name.
  if (name !== 'fi-vehicle-catalog') {
    for (const file of [
      'test/picker.spec.ts',
      'test/selector.spec.ts',
      'test/fixtures/selector/index.html',
      'test/fixtures/search/index.html',
      'src/VehiclePicker.tsx',
    ]) {
      const path = join(consumer, file);
      writeFileSync(path, readFileSync(path, 'utf8').replaceAll('fi-vehicle-catalog', name));
    }
  }
  assert.equal(readFileSync(join(consumer, 'node_modules', name, 'data-manifest.json'), 'utf8'), readFileSync('dist-pkg/data-manifest.json', 'utf8'));

  run('run', 'typecheck');
  run('run', 'build', '--', '--base', '/shop/', '--manifest');
  for (const fixture of ['selector', 'search']) {
    run('run', 'build', '--', `test/fixtures/${fixture}`, '--base', `/shop/${fixture}/`, '--outDir', join(consumer, 'dist', fixture), '--manifest');
  }
  execFileSync(npm, ['run', 'site'], { stdio: 'inherit' });
  cpSync('site', join(consumer, 'dist', 'demo'), { recursive: true });
  if (process.argv.includes('--docker')) {
    const examplePackage = JSON.parse(readFileSync(join(consumer, 'package.json'), 'utf8')) as {
      devDependencies: { '@playwright/test': string };
    };
    const version = examplePackage.devDependencies['@playwright/test'];
    assert.match(version, /^\d+\.\d+\.\d+$/, 'Pin @playwright/test to the exact version of the Docker image');
    assert.ok(process.getuid && process.getgid, 'Docker smoke checks require a Unix runner');

    // Keep using the runner's selected Node version for Vite and the browser tests.
    const nodeDirectory = dirname(dirname(process.execPath));
    execFileSync(
      'docker',
      [
        'run',
        '--rm',
        '--init',
        '--shm-size=1g',
        '--user',
        `${process.getuid()}:${process.getgid()}`,
        '--env',
        'CI',
        '--env',
        'HOME=/tmp',
        '--mount',
        `type=bind,source=${consumer},target=/example`,
        '--mount',
        `type=bind,source=${nodeDirectory},target=/opt/smoke-node,readonly`,
        '--workdir',
        '/example',
        `mcr.microsoft.com/playwright:v${version}-noble`,
        'sh',
        '-c',
        'export PATH="/opt/smoke-node/bin:$PATH"; exec npm run test:browser',
      ],
      { stdio: 'inherit' },
    );
  } else {
    if (!process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) {
      const systemDeps = process.argv.includes('--with-deps') ? ['--with-deps'] : [];
      run('exec', '--', 'playwright', 'install', ...systemDeps, '--only-shell', 'chromium');
    }
    run('run', 'test:browser');
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
