import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { comparePackages, packedFingerprint, readPackedFiles, type PackedFiles } from './package-comparison.ts';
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

interface ReleaseCommit {
  message: string;
  paths: string[];
}

const packageBuildInput = /^(?:scripts\/package(?:-data)?\.ts|tsconfig(?:\.package)?\.json|package(?:-lock)?\.json)$/;
const dataSource =
  /^(?:data\/|src\/(?:catalog|normalize|mercedes|plausible|types)\.ts$|scripts\/(?:build(?:-info)?|download|split|package(?:-data)?)\.ts$)/;

export function planRelease(
  baseline: ReleaseManifest,
  staged: ReleaseManifest,
  changes: ReturnType<typeof comparePackages>,
  commits: ReleaseCommit[],
) {
  const changedSources = new Set(
    changes.code
      .filter(({ path }) => path.startsWith('client/'))
      .map(({ path }) => path.replace(/^client\//, 'src/').replace(/(?:\.d)?\.[cm]?[jt]s$/, '.ts')),
  );
  const appliesToCode = (commit: ReleaseCommit) =>
    changes.code.length > 0 && commit.paths.some((path) => changedSources.has(path) || packageBuildInput.test(path));
  const appliesToData = (commit: ReleaseCommit) => changes.data.length > 0 && commit.paths.some((path) => dataSource.test(path));
  const applicable = commits.filter((commit) => appliesToCode(commit) || appliesToData(commit));
  const codeMessages = applicable.filter(appliesToCode).map(({ message }) => message);
  const dataBreakingMessages = applicable
    .filter((commit) => appliesToData(commit) && parseCommit(commit.message).breaking)
    .map(({ message }) => message);
  const codeBump = decideRelease({
    lastVersion: baseline.version,
    commitMessages: codeMessages,
    dataHash: baseline.dataHash,
    lastDataHash: baseline.dataHash,
  }).bump;
  const decision = decideRelease({
    lastVersion: baseline.version,
    commitMessages: [...codeMessages, ...dataBreakingMessages],
    dataHash: staged.dataHash,
    lastDataHash: baseline.dataHash,
  });
  const review = changes.code.length > 0 && codeBump === 'none';
  const reason = review
    ? decision.nextVersion
      ? `${decision.reason} Package changes have no classified bump and ride with this release.`
      : 'Package changes have no classified bump. Review the changed paths before a release.'
    : !decision.nextVersion
      ? 'No releasable commits or changed catalog data. Packed code and catalog data match.'
      : decision.reason;
  return {
    ...decision,
    reason,
    applicableCommits: applicable.map(({ message }) => parseCommit(message).subject),
    catalogOnly: codeBump === 'none' && dataBreakingMessages.length === 0,
  };
}

export interface ReleaseManifest {
  version: string;
  sourceCommit: string;
  dataHash: string;
  snapshotDate?: string | null;
}

export function releaseNotes(input: {
  commitMessages: string[];
  snapshotDate?: string | null;
  repo: string;
  previousTag: string;
  tag: string;
  catalogOnly?: boolean;
}) {
  const { commitMessages, snapshotDate, repo, previousTag, tag, catalogOnly } = input;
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
  if (catalogOnly ?? (!entries['Breaking changes'].length && !entries.Features.length && !entries['Bug fixes and performance'].length)) {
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
  createRelease: (manifest: ReleaseManifest, baseline?: ReleaseManifest, catalogOnly?: boolean) => void;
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

export function ensureReleaseMetadata(manifest: ReleaseManifest, services: ReleaseServices, baseline?: ReleaseManifest, catalogOnly?: boolean) {
  const { tag, release } = checkMetadata(manifest, services);
  if (!tag) services.createTag(manifest);
  if (!release) services.createRelease(manifest, baseline, catalogOnly);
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
  if (result.status !== 0 || result.error) {
    throw new Error(`${command} ${args[0]} failed (exit ${result.status ?? 'unavailable'}).`, { cause: result.error });
  }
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

function readNpmPackage(name: string, version: string) {
  if (!readNpmVersion(name, version)) return null;
  mkdirSync('.cache', { recursive: true });
  const dir = mkdtempSync(resolve('.cache/registry-'));
  try {
    const packs = readRegistry<{ filename: string }[]>('pack', `${name}@${version}`, ['--ignore-scripts', '--pack-destination', dir]);
    if (packs === null) return null;
    const files = readPackedFiles(packPath(dir, packs));
    return { files, manifest: packedManifest(files, name, version) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function packPath(dir: string, packs: { filename: string }[]) {
  if (packs.length !== 1 || !/^[a-z0-9._-]+\.tgz$/i.test(packs[0]?.filename)) throw new Error('Expected exactly one npm tarball.');
  return join(dir, packs[0].filename);
}

function packedManifest(files: PackedFiles, name: string, version: string) {
  const pkg = JSON.parse(files.get('package.json')?.toString('utf8') ?? 'null');
  if (pkg?.name !== name || pkg.version !== version) throw new Error('Packed package does not match the requested name and version.');
  return readManifest(files.get('data-manifest.json')?.toString('utf8') ?? 'null', version);
}

function packStagedPackage() {
  mkdirSync('.cache', { recursive: true });
  const dir = mkdtempSync(resolve('.cache/preview-'));
  try {
    const packs = JSON.parse(npm('pack', './dist-pkg', '--json', '--ignore-scripts', '--pack-destination', dir));
    return readPackedFiles(packPath(dir, packs));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function releaseCommits(baseline: string, head: string): ReleaseCommit[] {
  const commits = git('log', '--first-parent', '--format=%H', `${baseline}..${head}`);
  return commits
    ? commits.split('\n').map((commit) => ({
        message: git('show', '-s', '--format=%B', commit),
        paths: git('diff', '--name-only', '--no-renames', '-z', `${commit}^1`, commit).split('\0').filter(Boolean),
      }))
    : [];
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
    createRelease(manifest, baseline, catalogOnly) {
      const tag = `v${manifest.version}`;
      const previousTag = baseline ? `v${baseline.version}` : previousReleaseTag(manifest);
      const previousCommit = baseline?.sourceCommit ?? git('rev-parse', `refs/tags/${previousTag}^{commit}`);
      const notes = releaseNotes({
        commitMessages: commitsSince(previousCommit, manifest.sourceCommit),
        snapshotDate: manifest.snapshotDate,
        repo,
        previousTag,
        tag,
        catalogOnly,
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
}

function requireUnregisteredVersion(name: string, version: string) {
  if (readNpmVersion(name, version)) throw new Error(`Version ${version} is already registered. Reconcile npm latest before proceeding.`);
}

function requirePlan(ticket: string) {
  if (process.env.NPM_RELEASE_PLAN !== ticket) throw new Error('The package, baseline or decision changed since planning. Run a fresh release plan.');
}

async function publishArtifact(
  name: string,
  decision: string,
  staged: ReleaseManifest,
  repo: string,
  stagedFiles: PackedFiles,
  baseline: NonNullable<ReturnType<typeof readNpmPackage>>,
) {
  const manifest = { ...staged, version: decision };
  const packageJson = JSON.parse(stagedFiles.get('package.json')?.toString('utf8') ?? 'null');
  delete packageJson.private;
  const versionedFiles = new Map(stagedFiles);
  for (const [path, content] of [
    ['package.json', `${JSON.stringify({ ...packageJson, version: manifest.version }, null, 2)}\n`],
    ['data-manifest.json', `${JSON.stringify(manifest, null, 2)}\n`],
    ['README.md', packageReadme({ name, version: manifest.version, sourceCommit: manifest.sourceCommit })],
  ]) {
    writeFileSync(join(stage, path), content);
    versionedFiles.set(path, Buffer.from(content));
  }
  mkdirSync('.cache', { recursive: true });
  const dir = mkdtempSync(resolve('.cache/release-'));
  try {
    const smoke = spawnSync('npm', ['run', 'package:smoke'], { stdio: 'inherit', env: { ...process.env, PACKAGE_TARBALL_DIR: dir } });
    if (smoke.status !== 0 || smoke.error) throw new Error('Final package smoke check failed.');
    const files = readdirSync(dir);
    if (files.length !== 1 || !files[0].endsWith('.tgz')) throw new Error('Expected exactly one verified tarball to publish.');
    const tarball = join(dir, files[0]);
    const verifiedFingerprint = packedFingerprint(versionedFiles);
    if (packedFingerprint(readPackedFiles(tarball)) !== verifiedFingerprint) {
      throw new Error('The final verified tarball differs from the planned package.');
    }
    const current = readNpmVersion(name, 'latest') === baseline.manifest.version && readNpmPackage(name, baseline.manifest.version);
    if (!current || packedFingerprint(current.files) !== packedFingerprint(baseline.files)) {
      throw new Error('The npm latest baseline changed during verification. Run a fresh release plan.');
    }
    requireCurrentMain(repo, staged.sourceCommit);
    requireUnregisteredVersion(name, decision);
    const publish = spawnSync('npm', ['publish', tarball, '--access', 'public', '--provenance', `--registry=${registryUrl}`], {
      stdio: 'inherit',
    });
    console.log(`Waiting up to ${registryWaitMs / 60_000} minutes to verify ${name}@${decision} and npm latest.`);
    const registered = await waitForPublishedManifest(
      manifest,
      () => {
        const published = readNpmPackage(name, decision);
        if (!published) return null;
        if (packedFingerprint(published.files) !== verifiedFingerprint) {
          throw new Error('Registry tarball differs from the verified package that was submitted.');
        }
        return published.manifest;
      },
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
  const baseline = latestVersion && name ? readNpmPackage(name, latestVersion) : null;
  const latest = baseline?.manifest;
  const bootstrap = latest?.version === bootstrapVersion ? latest : latest && name ? readNpmPackage(name, bootstrapVersion)?.manifest : null;
  const services = githubServices(repo, head);
  const state = baselineState(bootstrap ?? null, latest ?? null, services);
  if (!name || !baseline || !latest || state === 'bootstrap-missing') {
    const message = 'Bootstrap missing. An approved npm package, its 0.1.0 manifest, tag, and GitHub Release are required.';
    if (publishing) throw new Error(message);
    console.log(message);
    return;
  }
  if (bootstrap && execute('git', ['merge-base', '--is-ancestor', bootstrap.sourceCommit, latest.sourceCommit]).status !== 0) {
    throw new Error('The npm latest package predates the bootstrap source commit.');
  }
  console.log('Registry baseline', latest);
  function markActionable(ticket: string) {
    if (eligible) requireCurrentMain(repo, head);
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, eligible ? `actionable=true\npublishable=true\nrelease-plan=${ticket}\n` : 'actionable=true\n');
    }
  }

  const baselineFingerprint = packedFingerprint(baseline.files);
  if (state === 'repair') {
    const ticket = JSON.stringify(['repair', head, baselineFingerprint]);
    console.log(`Release v${latest.version} requires GitHub metadata reconciliation.`);
    if (publishing) {
      requirePlan(ticket);
      requireCurrentMain(repo, head);
      ensureReleaseMetadata(latest, services);
    } else {
      markActionable(ticket);
    }
    return;
  }
  const files = packStagedPackage();
  const packed = packedManifest(files, name, staged.version);
  if (!matchesManifest(packed, staged)) throw new Error('Packed manifest differs from the staged build.');
  const changes = comparePackages(baseline.files, files, latest.dataHash, packed.dataHash);
  const decision = planRelease(latest, packed, changes, releaseCommits(latest.sourceCommit, head));
  console.log('Packed changes', JSON.stringify(changes, null, 2));
  console.log('Release decision', decision);
  if (!decision.nextVersion) {
    if (publishing) throw new Error('The planned release is no longer actionable. Run a fresh release plan.');
    return;
  }
  const ticket = JSON.stringify(['publish', head, baselineFingerprint, packedFingerprint(files), decision.nextVersion]);
  const next = services.metadata(decision.nextVersion);
  if (next.tag || next.release) throw new Error(`GitHub already has metadata for unpublished version ${decision.nextVersion}.`);
  if (!publishing) {
    requireUnregisteredVersion(name, decision.nextVersion);
    markActionable(ticket);
  } else {
    requirePlan(ticket);
    const manifest = await publishArtifact(name, decision.nextVersion, packed, repo, files, baseline);
    ensureReleaseMetadata(manifest, services, latest, decision.catalogOnly);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
