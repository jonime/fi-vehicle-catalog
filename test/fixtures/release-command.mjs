#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const command = basename(process.argv[1]);
const args = process.argv.slice(2);
const [action, target] = args;
const state = JSON.parse(readFileSync('state.json', 'utf8'));
const json = (value) => console.log(JSON.stringify(value));
const save = () => writeFileSync('state.json', JSON.stringify(state));
const record = (operation) => appendFileSync('writes', operation + '\n');

function stageFiles() {
  return Object.fromEntries(
    readdirSync('dist-pkg', { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        return [path.slice('dist-pkg/'.length), readFileSync(path, 'utf8')];
      }),
  );
}

function pack(destination, files) {
  const temp = mkdtempSync('.cache/fake-pack-');
  try {
    for (const [path, content] of Object.entries(files)) {
      const file = join(temp, 'package', path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
    execFileSync('tar', ['-czf', resolve(destination), '-C', temp, ...Object.keys(files).map((path) => 'package/' + path)]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (command === 'git') {
  if (action === 'rev-parse') {
    console.log(target === 'HEAD' ? state.head : state.tags[target.match(/v([\d.]+)/)[1]]);
  } else if (action === 'show-ref') {
    process.exit(state.tags[args.at(-1).match(/v([\d.]+)/)[1]] ? 0 : 1);
  } else if (action === 'merge-base') {
    process.exit(args[2] === state.invalidCommit ? 1 : 0);
  } else if (action === 'log') {
    const [base, head] = args[2].split('..');
    const messages = base === head ? [] : state.messages;
    console.log(args.includes('--format=%H') ? messages.map((_, i) => String(i + 1)).join('\n') : messages.map(({ message }) => message).join('\0'));
  } else if (action === 'show') {
    console.log(state.messages[Number(args.at(-1)) - 1].message);
  } else if (action === 'diff') {
    process.stdout.write(state.messages[Number(args.at(-1)) - 1].paths.join('\0') + '\0');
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
  if (action === 'pack' && target === './dist-pkg') {
    if (state.stagedPackResult !== undefined) {
      json(state.stagedPackResult);
      process.exit(0);
    }
    const filename = 'staged.tgz';
    pack(join(args[args.indexOf('--pack-destination') + 1], filename), stageFiles());
    json([{ filename }]);
  } else if (action === 'view' || action === 'pack') {
    const requested = target.split('@').at(-1);
    const version = requested === 'latest' ? state.latest : requested;
    const files = state.registry[version];
    if (!files) {
      json({ error: { code: 'E404' } });
      process.exit(1);
    }
    if (action === 'view') json(version);
    else {
      const filename = version + '.tgz';
      pack(join(args[args.indexOf('--pack-destination') + 1], filename), files);
      json([{ filename }]);
    }
  } else if (action === 'run' && target === 'package:smoke') {
    if (state.failSmoke) process.exit(1);
    if (state.advanceMain) state.main = state.advanceMain;
    if (state.advanceLatest) state.latest = state.advanceLatest;
    save();
    const files = stageFiles();
    if (state.changeArtifact) files['client/index.js'] += '\n// Changed during smoke';
    pack(join(process.env.PACKAGE_TARBALL_DIR, 'verified.tgz'), files);
  } else if (action === 'publish') {
    const files = stageFiles();
    const manifest = JSON.parse(files['data-manifest.json']);
    record('publish:' + manifest.version);
    state.registry[manifest.version] = files;
    state.latest = manifest.version;
    save();
  } else {
    throw new Error(`Unexpected npm call: ${args}`);
  }
} else {
  throw new Error(`Unexpected command: ${command}`);
}
