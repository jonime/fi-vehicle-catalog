import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { packageReadme } from './package-readme.ts';

const bootstrapVersion = '0.1.0';
const registryUrl = 'https://registry.npmjs.org/';
const registryReadFlags = [
  `--registry=${registryUrl}`,
  '--prefer-online',
  '--fetch-retries=1',
  '--fetch-retry-mintimeout=1000',
  '--fetch-timeout=10000',
];
const registryWaitMs = 20 * 60 * 1000;
const registryPollMs = 30 * 1000;
const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const conventional = /^([a-z][a-z0-9-]*)(?:\([^()\r\n]+\))?(!)?: \S/;
const breakingFooter = /^(?:BREAKING CHANGE|BREAKING-CHANGE): \S/m;
const precedence = ['none', 'patch', 'minor', 'major'] as const;
type Bump = (typeof precedence)[number];

function parseCommit(message: string) {
  const [header, ...paragraphs] = message.trim().split(/\r?\n\s*\r?\n/);
  const subject = header.split(/\r?\n/)[0];
  const match = conventional.exec(subject);
  return { subject, type: match?.[1], breaking: Boolean(match?.[2]) || breakingFooter.test(paragraphs.at(-1) ?? '') };
}

export function decideRelease(input: { lastVersion: string; commitMessages: string[]; dataHash: string; lastDataHash: string }) {
  const match = input.lastVersion.match(stableVersion);
  if (!match) throw new Error(`Invalid release baseline version: ${input.lastVersion}`);
  const [major, minor, patch] = match.slice(1).map(Number);
  if (![major, minor, patch].every(Number.isSafeInteger)) throw new Error('Release version exceeds the safe integer range.');
  let bump: Bump = 'none';
  for (const message of input.commitMessages) {
    const { type, breaking } = parseCommit(message);
    const next = breaking ? 'major' : type === 'feat' ? 'minor' : /^(fix|perf|data)$/.test(type ?? '') ? 'patch' : 'none';
    if (precedence.indexOf(next) > precedence.indexOf(bump)) bump = next;
  }
  let reason = bump === 'none' ? 'No releasable commits or changed catalog data.' : `Commit messages require a ${bump} bump.`;
  if (bump === 'none' && input.dataHash !== input.lastDataHash) {
    bump = 'patch';
    reason = 'Catalog data hash changed.';
  } else if (bump === 'major' && major === 0) {
    bump = 'minor';
    reason = 'Breaking change before 1.0.0.';
  }
  const nextVersion =
    bump === 'major' ? `${major + 1}.0.0` : bump === 'minor' ? `${major}.${minor + 1}.0` : bump === 'patch' ? `${major}.${minor}.${patch + 1}` : null;
  return { bump, nextVersion, reason };
}

export interface ReleaseManifest {
  version: string;
  sourceCommit: string;
  dataHash: string;
  snapshotDate?: string | null;
}

export function releaseNotes(input: { commitMessages: string[]; snapshotDate?: string | null; repo: string; previousTag: string; tag: string }) {
  const { commitMessages, snapshotDate, repo, previousTag, tag } = input;
  const repoUrl = `https://github.com/${repo}`;
  const entries: Record<string, string[]> = {
    'Breaking changes': [],
    Features: [],
    'Bug fixes and performance': [],
    'Catalog data': [],
    Documentation: [],
    Maintenance: [],
  };
  for (const message of commitMessages) {
    const { subject, type, breaking } = parseCommit(message);
    if (!subject) continue;
    if (breaking) entries['Breaking changes'].push(subject);
    else if (type === 'feat') entries.Features.push(subject);
    else if (type === 'fix' || type === 'perf') entries['Bug fixes and performance'].push(subject);
    else if (type === 'data') entries['Catalog data'].push(subject);
    else if (type === 'docs') entries.Documentation.push(subject);
    else entries.Maintenance.push(subject);
  }
  // A published release without a code or breaking change was driven by catalog data.
  if (!entries['Breaking changes'].length && !entries.Features.length && !entries['Bug fixes and performance'].length) {
    const date = typeof snapshotDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(snapshotDate) ? snapshotDate : 'date unavailable';
    entries['Catalog data'].unshift(`Traficom snapshot: ${date}.`);
  }
  const notes = Object.entries(entries)
    .filter(([, subjects]) => subjects.length)
    .map(([heading, subjects]) => {
      const bullets = subjects.map((subject) => `- ${subject.replace(/ \(#(\d+)\)$/, ` ([#$1](${repoUrl}/pull/$1))`)}`);
      return [`## ${heading}`, ...bullets].join('\n');
    });
  return [...notes, `[Full changelog](${repoUrl}/compare/${previousTag}...${tag})`].join('\n\n');
}

interface ReleaseMetadata {
  tag: string | null;
  release: boolean;
}

interface ReleaseServices {
  metadata: (version: string) => ReleaseMetadata;
  validateCommit: (commit: string) => void;
  createTag: (manifest: ReleaseManifest) => void;
  createRelease: (manifest: ReleaseManifest, baseline?: ReleaseManifest) => void;
}

function checkMetadata(manifest: ReleaseManifest, service: ReleaseServices) {
  service.validateCommit(manifest.sourceCommit);
  const { tag, release } = service.metadata(manifest.version);
  if (tag && tag !== manifest.sourceCommit) throw new Error(`Tag v${manifest.version} points to a different source commit.`);
  if (release && !tag) throw new Error(`GitHub Release v${manifest.version} has no corresponding Git tag.`);
  return { tag, release };
}

export function baselineState(bootstrap: ReleaseManifest | null, latest: ReleaseManifest | null, services: ReleaseServices) {
  if (!bootstrap || !latest) return 'bootstrap-missing';
  if (bootstrap.version !== bootstrapVersion) throw new Error('Expected the immutable 0.1.0 bootstrap package.');
  if (latest.version.startsWith('0.0.')) throw new Error('npm latest predates the 0.1.0 bootstrap.');
  const initial = checkMetadata(bootstrap, services);
  if (!initial.tag || !initial.release) return 'bootstrap-missing';
  if (latest.version === bootstrapVersion) {
    if (!matchesManifest(latest, bootstrap)) throw new Error('The npm latest package conflicts with the bootstrap manifest.');
    return 'ready';
  }
  const current = checkMetadata(latest, services);
  return current.tag && current.release ? 'ready' : 'repair';
}

export function ensureReleaseMetadata(manifest: ReleaseManifest, services: ReleaseServices, baseline?: ReleaseManifest) {
  const { tag, release } = checkMetadata(manifest, services);
  if (!tag) services.createTag(manifest);
  if (!release) services.createRelease(manifest, baseline);
}

function matchesManifest(a: ReleaseManifest | null, b: ReleaseManifest) {
  return a?.version === b.version && a.sourceCommit === b.sourceCommit && a.dataHash === b.dataHash;
}

function readManifest(json: string, version?: string): ReleaseManifest {
  const value = JSON.parse(json);
  if (
    typeof value?.version !== 'string' ||
    !stableVersion.test(value.version) ||
    (version && value.version !== version) ||
    typeof value.sourceCommit !== 'string' ||
    !/^[a-f0-9]{40}$/.test(value.sourceCommit) ||
    typeof value.dataHash !== 'string' ||
    !/^v1:[a-f0-9]{64}$/.test(value.dataHash)
  ) {
    throw new Error('Package data manifest has an invalid version, source commit, or data hash.');
  }
  return value;
}

const execute = (command: string, args: string[], timeout?: number, input?: string) =>
  spawnSync(command, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout, input });
function required(command: string, args: string[], input?: string) {
  const result = execute(command, args, undefined, input);
  if (result.status !== 0 || result.error) throw new Error(`${command} ${args[0]} failed (exit ${result.status ?? 'unavailable'}).`);
  return result.stdout.trim();
}
const git = (...args: string[]) => required('git', args);
const npm = (...args: string[]) => required('npm', args);
const stage = 'dist-pkg';

function readRegistry<T>(action: string, spec: string, args: string[]): T | null {
  const result = execute('npm', [action, spec, ...args, '--json', ...registryReadFlags], 30_000);
  if (result.status === 0 && !result.error) return JSON.parse(result.stdout) as T;

  let code: string | undefined;
  try {
    code = JSON.parse(result.stdout)?.error?.code;
  } catch {
    // A transport failure can leave stdout empty.
  }
  if (!result.error && (code === 'E404' || code === 'ETARGET')) return null;
  throw new Error(`npm ${action} could not verify ${spec} (${code ?? result.status ?? 'process failed'}).`, { cause: result.error });
}

function readNpmVersion(name: string, version: string) {
  const resolved = readRegistry<unknown>('view', `${name}@${version}`, ['version']);
  if (resolved === null) return null;
  if (typeof resolved !== 'string' || !stableVersion.test(resolved) || (version !== 'latest' && resolved !== version)) {
    throw new Error(`npm returned an invalid version for ${name}@${version}.`);
  }
  return resolved;
}

function readNpmManifest(name: string, version: string) {
  if (!readNpmVersion(name, version)) return null;
  mkdirSync('.cache', { recursive: true });
  const dir = mkdtempSync(resolve('.cache/registry-'));
  try {
    const packs = readRegistry<{ filename: string }[]>('pack', `${name}@${version}`, ['--ignore-scripts', '--pack-destination', dir]);
    if (packs === null) return null;
    const [pack] = packs;
    const tarball = join(dir, pack.filename);
    const packageJson = JSON.parse(required('tar', ['-xOf', tarball, 'package/package.json']));
    if (packageJson.name !== name || packageJson.version !== version) throw new Error('Registry tarball does not match the requested package.');
    return readManifest(required('tar', ['-xOf', tarball, 'package/data-manifest.json']), version);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function commitsSince(baseline: string, head: string) {
  return git('log', '--format=%B%x00', `${baseline}..${head}`).split('\0');
}

function previousReleaseTag(manifest: ReleaseManifest) {
  const tags = git('tag', '--merged', manifest.sourceCommit, '--sort=-version:refname').split('\n');
  const previous = tags.find((tag) => {
    const version = tag.slice(1);
    return tag.startsWith('v') && stableVersion.test(version) && version.localeCompare(manifest.version, 'en', { numeric: true }) < 0;
  });
  if (!previous) throw new Error(`No previous release tag for v${manifest.version}.`);
  return previous;
}

function githubServices(repo: string, head: string): ReleaseServices {
  return {
    validateCommit(commit) {
      if (execute('git', ['merge-base', '--is-ancestor', commit, head]).status !== 0)
        throw new Error(`Release commit ${commit} is outside this build's history.`);
    },
    metadata(version) {
      const ref = `refs/tags/v${version}`;
      const tagResult = execute('git', ['show-ref', '--verify', '--quiet', ref]);
      if (tagResult.error || ![0, 1].includes(tagResult.status ?? -1)) throw new Error(`Could not read tag v${version}.`);
      const tag = tagResult.status === 0 ? git('rev-parse', `${ref}^{commit}`) : null;
      const result = execute('gh', ['api', `repos/${repo}/releases/tags/v${version}`]);
      if (result.status === 1 && /\bHTTP 404\b/.test(result.stderr)) return { tag, release: false };
      if (result.status !== 0 || result.error) throw new Error(`Could not verify GitHub Release v${version}.`);
      const release = JSON.parse(result.stdout);
      if (release.tag_name !== `v${version}` || release.draft || release.prerelease)
        throw new Error(`GitHub Release v${version} conflicts with the stable npm release.`);
      return { tag, release: true };
    },
    createTag(manifest) {
      required('gh', [
        'api',
        '--method',
        'POST',
        `repos/${repo}/git/refs`,
        '-f',
        `ref=refs/tags/v${manifest.version}`,
        '-f',
        `sha=${manifest.sourceCommit}`,
      ]);
    },
    createRelease(manifest, baseline) {
      const tag = `v${manifest.version}`;
      const previousTag = baseline ? `v${baseline.version}` : previousReleaseTag(manifest);
      const previousCommit = baseline?.sourceCommit ?? git('rev-parse', `refs/tags/${previousTag}^{commit}`);
      const notes = releaseNotes({
        commitMessages: commitsSince(previousCommit, manifest.sourceCommit),
        snapshotDate: manifest.snapshotDate,
        repo,
        previousTag,
        tag,
      });
      required('gh', ['release', 'create', tag, '--repo', repo, '--verify-tag', '--title', tag, '--notes-file', '-'], notes);
    },
  };
}

function requireCurrentMain(repo: string, head: string) {
  const main = required('gh', ['api', `repos/${repo}/git/ref/heads/main`, '--jq', '.object.sha']);
  if (main !== head) throw new Error('This build is no longer the current main commit. Run the workflow again from main.');
}

export async function waitForPublishedManifest(
  manifest: ReleaseManifest,
  readPublished: () => ReleaseManifest | null,
  readLatest: () => string | null,
  timing = { now: () => performance.now(), wait: (ms: number) => delay(ms) },
): Promise<ReleaseManifest | null> {
  const deadline = timing.now() + registryWaitMs;
  let registered: ReleaseManifest | null = null;
  while (timing.now() < deadline) {
    registered ??= readPublished();
    if (registered && !matchesManifest(registered, manifest)) {
      throw new Error(`Registry version ${manifest.version} conflicts with the verified tarball.`);
    }
    if (registered && readLatest() === manifest.version) return registered;

    const remaining = deadline - timing.now();
    if (remaining > 0) await timing.wait(Math.min(registryPollMs, remaining));
  }
  return null;
}

function readStagedPackage(name: string, staged: ReleaseManifest) {
  const packageJson = JSON.parse(readFileSync(join(stage, 'package.json'), 'utf8'));
  if (packageJson.name !== name || packageJson.private !== true || packageJson.version !== staged.version)
    throw new Error('Staged package manifest does not match the verified build.');
  return packageJson;
}

function requireUnregisteredVersion(name: string, version: string) {
  if (readNpmVersion(name, version)) throw new Error(`Version ${version} is already registered. Reconcile npm latest before proceeding.`);
}

async function publishArtifact(name: string, decision: string, staged: ReleaseManifest, repo: string) {
  const manifest = { ...staged, version: decision };
  const packageFile = join(stage, 'package.json');
  const packageJson = readStagedPackage(name, staged);
  delete packageJson.private;
  writeFileSync(packageFile, `${JSON.stringify({ ...packageJson, version: manifest.version }, null, 2)}\n`);
  writeFileSync(join(stage, 'data-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(stage, 'README.md'), packageReadme({ name, version: manifest.version, sourceCommit: manifest.sourceCommit }));
  mkdirSync('.cache', { recursive: true });
  const dir = mkdtempSync(resolve('.cache/release-'));
  try {
    const smoke = spawnSync('npm', ['run', 'package:smoke'], { stdio: 'inherit', env: { ...process.env, PACKAGE_TARBALL_DIR: dir } });
    if (smoke.status !== 0 || smoke.error) throw new Error('Final package smoke check failed.');
    const files = readdirSync(dir);
    if (files.length !== 1 || !files[0].endsWith('.tgz')) throw new Error('Expected exactly one verified tarball to publish.');
    requireCurrentMain(repo, staged.sourceCommit);
    requireUnregisteredVersion(name, decision);
    const publish = spawnSync('npm', ['publish', join(dir, files[0]), '--access', 'public', '--provenance', `--registry=${registryUrl}`], {
      stdio: 'inherit',
    });
    console.log(`Waiting up to ${registryWaitMs / 60_000} minutes to verify ${name}@${decision} and npm latest.`);
    const registered = await waitForPublishedManifest(
      manifest,
      () => readNpmManifest(name, decision),
      () => readNpmVersion(name, 'latest'),
    );
    if (registered) return registered;
    throw new Error(
      `npm publish exited with ${publish.status ?? 'an unknown status'} and ${name}@${decision} could not be verified as latest within ${registryWaitMs / 60_000} minutes. Check npm before rerunning.`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const [, , mode, fixture] = process.argv;
  if ((mode !== '--dry-run' && mode !== '--publish') || (fixture && (mode !== '--dry-run' || fixture !== '--fixture')) || process.argv.length > 4) {
    throw new Error('Usage: node scripts/release.ts --dry-run [--fixture] or --publish');
  }
  const publishing = mode === '--publish';
  const name = process.env.NPM_PACKAGE_NAME;
  const repo = process.env.GITHUB_REPOSITORY ?? 'jonime/fi-vehicle-catalog';
  const manualPublish = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' && process.env.NPM_RELEASE_MODE === 'publish';
  if (manualPublish && process.env.GITHUB_REF !== 'refs/heads/main') {
    throw new Error('Manual publication requires the main branch.');
  }
  const eligible =
    process.env.GITHUB_ACTIONS === 'true' &&
    process.env.GITHUB_REF === 'refs/heads/main' &&
    (process.env.GITHUB_EVENT_NAME === 'schedule' || manualPublish) &&
    process.env.NPM_RELEASE_ENABLED === 'true' &&
    Boolean(name);
  if (publishing && !eligible) {
    throw new Error('Live publication requires an enabled scheduled or explicit manual publish run on main and an approved npm package name.');
  }

  const head = git('rev-parse', 'HEAD');
  const staged = readManifest(readFileSync(join(stage, 'data-manifest.json'), 'utf8'));
  if (head !== staged.sourceCommit) throw new Error('Staged package was produced for a different source commit.');
  if (name) readStagedPackage(name, staged);
  if (publishing) {
    requireCurrentMain(repo, head);
  } else {
    const [packed] = JSON.parse(npm('pack', '--dry-run', './dist-pkg', '--json', '--ignore-scripts'));
    console.log('Private package', { name: packed.name, version: packed.version, files: packed.files.length, size: packed.size });
  }
  if (fixture) {
    const decision = decideRelease({
      lastVersion: bootstrapVersion,
      commitMessages: ['feat: fixture feature'],
      dataHash: staged.dataHash,
      lastDataHash: staged.dataHash,
    });
    console.log('Fixture baseline and decision', { version: bootstrapVersion, ...decision });
    return;
  }
  const latestVersion = name ? readNpmVersion(name, 'latest') : null;
  const latest = latestVersion && name ? readNpmManifest(name, latestVersion) : null;
  const bootstrap = latest?.version === bootstrapVersion ? latest : latest && name ? readNpmManifest(name, bootstrapVersion) : null;
  const services = githubServices(repo, head);
  const state = baselineState(bootstrap, latest, services);
  if (!name || !latest || state === 'bootstrap-missing') {
    const message = 'Bootstrap missing. An approved npm package, its 0.1.0 manifest, tag, and GitHub Release are required.';
    if (publishing) throw new Error(message);
    console.log(message);
    return;
  }
  if (bootstrap && execute('git', ['merge-base', '--is-ancestor', bootstrap.sourceCommit, latest.sourceCommit]).status !== 0) {
    throw new Error('The npm latest package predates the bootstrap source commit.');
  }
  console.log('Registry baseline', latest);
  function markActionable() {
    if (eligible) requireCurrentMain(repo, head);
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, eligible ? 'actionable=true\npublishable=true\n' : 'actionable=true\n');
    }
  }

  if (state === 'repair') {
    console.log(`Release v${latest.version} requires GitHub metadata reconciliation.`);
    if (publishing) {
      requireCurrentMain(repo, head);
      ensureReleaseMetadata(latest, services);
    } else {
      markActionable();
    }
    return;
  }
  const decision = decideRelease({
    lastVersion: latest.version,
    commitMessages: commitsSince(latest.sourceCommit, head),
    dataHash: staged.dataHash,
    lastDataHash: latest.dataHash,
  });
  console.log('Release decision', decision);
  if (!decision.nextVersion) return;
  const next = services.metadata(decision.nextVersion);
  if (next.tag || next.release) throw new Error(`GitHub already has metadata for unpublished version ${decision.nextVersion}.`);
  if (!publishing) {
    requireUnregisteredVersion(name, decision.nextVersion);
    markActionable();
  } else {
    const manifest = await publishArtifact(name, decision.nextVersion, staged, repo);
    ensureReleaseMetadata(manifest, services, latest);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
