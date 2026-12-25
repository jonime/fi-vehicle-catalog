#!/usr/bin/env node
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const command = basename(process.argv[1]);
const args = process.argv.slice(2);
const [action, target] = args;
const state = JSON.parse(readFileSync('state.json', 'utf8'));
const json = (value) => console.log(JSON.stringify(value));
const save = () => writeFileSync('state.json', JSON.stringify(state));
const record = (operation) => appendFileSync('writes', operation + '\n');

if (command === 'git') {
  if (action === 'rev-parse') {
    console.log(target === 'HEAD' ? state.head : state.tags[target.match(/v([\d.]+)/)[1]]);
  } else if (action === 'show-ref') {
    process.exit(state.tags[args.at(-1).match(/v([\d.]+)/)[1]] ? 0 : 1);
  } else if (action === 'merge-base') {
    process.exit(args[2] === state.invalidCommit ? 1 : 0);
  } else if (action === 'log') {
    const [base, head] = args[2].split('..');
    console.log(base === head ? '' : state.messages.join('\0'));
  } else if (action === 'tag') {
    console.log(
      Object.keys(state.tags)
        .map((version) => 'v' + version)
        .reverse()
        .join('\n'),
    );
  } else {
    throw new Error(`Unexpected git call: ${args}`);
  }
} else if (command === 'gh') {
  if (target?.includes('/git/ref/heads/main')) {
    console.log(state.main);
  } else if (target?.includes('/releases/tags/v')) {
    const version = target.split('/v').at(-1);
    if (!state.releases.includes(version)) {
      console.error('HTTP 404');
      process.exit(1);
    }
    json({ tag_name: 'v' + version });
  } else if (target === '--method') {
    const version = args.find((arg) => arg.startsWith('ref=refs/tags/v')).slice('ref=refs/tags/v'.length);
    record('tag:' + version);
    state.tags[version] = args.find((arg) => arg.startsWith('sha=')).slice(4);
    save();
  } else if (action === 'release' && target === 'create') {
    if (state.failRelease) process.exit(1);
    const version = args[2].slice(1);
    record('release:' + version);
    state.releases.push(version);
    save();
  } else {
    throw new Error(`Unexpected gh call: ${args}`);
  }
} else if (command === 'npm') {
  if (action === 'pack' && target === '--dry-run') {
    json([{ ...JSON.parse(readFileSync('dist-pkg/package.json', 'utf8')), files: [], size: 10 }]);
  } else if (action === 'view' || action === 'pack') {
    const requested = target.split('@').at(-1);
    const version = requested === 'latest' ? state.latest : requested;
    if (!state.registry[version]) {
      json({ error: { code: 'E404' } });
      process.exit(1);
    }
    json(action === 'view' ? version : [{ filename: version + '.tgz' }]);
  } else if (action === 'run' && target === 'package:smoke') {
    if (state.failSmoke) process.exit(1);
    if (state.advanceMain) {
      state.main = state.advanceMain;
      save();
    }
    writeFileSync(join(process.env.PACKAGE_TARBALL_DIR, 'verified.tgz'), '');
  } else if (action === 'publish') {
    const manifest = JSON.parse(readFileSync('dist-pkg/data-manifest.json', 'utf8'));
    record('publish:' + manifest.version);
    state.registry[manifest.version] = manifest;
    state.latest = manifest.version;
    save();
  } else {
    throw new Error(`Unexpected npm call: ${args}`);
  }
} else if (command === 'tar') {
  const version = basename(target, '.tgz');
  json(args[2] === 'package/package.json' ? { name: 'catalog-test', version } : state.registry[version]);
} else {
  throw new Error(`Unexpected command: ${command}`);
}
