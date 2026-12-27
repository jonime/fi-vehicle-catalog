import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { packageDataHash } from '../scripts/package-data.ts';
import { packedFixture } from './fixtures/packed-package.ts';
import {
  baselineState,
  decideRelease,
  ensureReleaseMetadata,
  releaseNotes,
  waitForPublishedManifest,
  type ReleaseManifest,
} from '../scripts/release.ts';

const decide = (version: string, commitMessages: string[], dataHash = 'old') =>
  decideRelease({ lastVersion: version, commitMessages, dataHash, lastDataHash: 'old' });

test('conventional commit types select the highest bump', () => {
  for (const type of ['fix', 'perf', 'data']) assert.equal(decide('1.2.3', [`${type}: change`]).nextVersion, '1.2.4');
  for (const type of ['docs', 'chore', 'ci', 'test', 'refactor', 'build', 'style'])
    assert.equal(decide('1.2.3', [`${type}: change`]).nextVersion, null);
  assert.equal(decide('1.2.3', ['data: catalog', 'feat(client): feature', 'fix: bug']).nextVersion, '1.3.0');
  assert.equal(decide('1.2.3', ['feat: feature', 'docs!: remove lookup name', 'fix: bug']).nextVersion, '2.0.0');
  assert.equal(decide('1.2.3', ['feature: unsupported heading']).nextVersion, null);
});

test('breaking markers include conventional subjects and full-message footers', () => {
  const breaking = ['data!: renamed model', 'build(pkg)!: remove an export', 'docs: change\n\nSome context.\n\nBREAKING CHANGE: remove an export'];
  for (const message of breaking) {
    assert.equal(decide('1.2.3', [message]).nextVersion, '2.0.0');
    assert.equal(decide('0.2.3', [message]).nextVersion, '0.3.0');
  }
  assert.equal(decide('0.2.3', ['feat: feature']).nextVersion, '0.3.0');
  assert.equal(decide('1.2.3', ['docs: change\n\nBREAKING-CHANGE: removals']).nextVersion, '2.0.0');
  assert.equal(decide('1.2.3', ['docs: explain BREAKING CHANGE: formatting']).nextVersion, null);
});

test('data changes alone increment the patch and identical rebuilds yield no release', () => {
  assert.equal(decide('0.1.0', ['docs: change'], 'new').nextVersion, '0.1.1');
  assert.equal(decide('0.1.0', ['docs: change']).nextVersion, null);
  assert.equal(decide('0.1.0', ['feat: change'], 'new').nextVersion, '0.2.0');
  assert.throws(() => decide('v0.1.0', []), /Invalid release baseline/);
});

test('release planning detects selector-only data changes', () => {
  const index = {
    generatedAt: '2026-10-01',
    source: { url: 'https://example.com/archive.zip', size: 1024, lastModified: '2026-09-30' },
    makes: [{ name: 'Toyota', file: 'makes/toyota.json', models: 1, vehicles: 10 }],
  };
  const hash = (selector: string) =>
    packageDataHash('archive', index, (file) => Buffer.from(file === 'selector.json' ? selector : '{"name":"Toyota","models":[{"name":"Corolla"}]}'));
  const lastDataHash = hash('[{"name":"Toyota","models":["Corolla"]}]');
  const dataHash = hash('[{"name":"Toyota","models":["Corolla"],"families":["Corolla family"]}]');
  assert.equal(decideRelease({ lastVersion: '0.3.0', commitMessages: [], lastDataHash, dataHash }).nextVersion, '0.3.1');
});

const notes = (commitMessages: string[], snapshotDate: string | null = '2026-09-30') =>
  releaseNotes({ commitMessages, snapshotDate, repo: 'owner/catalog', previousTag: 'v0.1.0', tag: 'v0.1.1' });

test('release notes group squash titles and give breaking changes precedence', () => {
  assert.equal(
    notes([
      'docs: explain setup (#50)',
      'fix(client): retry the index (#51)',
      'perf: reduce lookups',
      'ci: update workflow',
      'feat: add a lookup',
      'data: reconcile aliases',
      'data!: rename a model',
      'docs: document export removal\n\nBREAKING CHANGE: remove an export',
      'Update dependencies',
      '',
    ]),
    [
      '## Breaking changes\n- data!: rename a model\n- docs: document export removal',
      '## Features\n- feat: add a lookup',
      '## Bug fixes and performance\n- fix(client): retry the index ([#51](https://github.com/owner/catalog/pull/51))\n- perf: reduce lookups',
      '## Catalog data\n- data: reconcile aliases',
      '## Documentation\n- docs: explain setup ([#50](https://github.com/owner/catalog/pull/50))',
      '## Maintenance\n- ci: update workflow\n- Update dependencies',
      '[Full changelog](https://github.com/owner/catalog/compare/v0.1.0...v0.1.1)',
    ].join('\n\n'),
  );
});

test('data-only release notes show the packaged snapshot date even without a data commit', () => {
  assert.match(notes([]), /^## Catalog data\n- Traficom snapshot: 2026-09-30\.\n\n\[Full changelog\]/);
  assert.match(notes(['docs: update examples']), /Traficom snapshot: 2026-09-30\.\n\n## Documentation/);
  assert.match(notes(['data: correct a model name'], null), /Traficom snapshot: date unavailable\.\n- data: correct a model name/);
});

const bootstrap: ReleaseManifest = { version: '0.1.0', sourceCommit: 'a'.repeat(40), dataHash: 'v1:' + 'b'.repeat(64) };
const next: ReleaseManifest = { version: '0.1.1', sourceCommit: 'c'.repeat(40), dataHash: 'v1:' + 'd'.repeat(64), snapshotDate: '2026-09-30' };
function fixture() {
  const tags = new Map<string, string>([[bootstrap.version, bootstrap.sourceCommit]]);
  const releases = new Set([bootstrap.version]);
  const calls: string[] = [];
  const services = {
    validateCommit(commit: string) {
      if (![bootstrap.sourceCommit, next.sourceCommit].includes(commit)) throw new Error('Commit outside main');
    },
    metadata(version: string) {
      return { tag: tags.get(version) ?? null, release: releases.has(version) };
    },
    createTag(manifest: ReleaseManifest) {
      calls.push(`tag:${manifest.version}`);
      tags.set(manifest.version, manifest.sourceCommit);
    },
    createRelease(manifest: ReleaseManifest) {
      calls.push(`release:${manifest.version}`);
      releases.add(manifest.version);
    },
  };
  return { tags, releases, calls, services };
}

test('missing bootstrap and conflicting tag or commit fail closed', () => {
  const { tags, releases, services } = fixture();
  assert.equal(baselineState(null, null, services), 'bootstrap-missing');
  assert.equal(baselineState(bootstrap, bootstrap, services), 'ready');
  releases.delete(bootstrap.version);
  assert.equal(baselineState(bootstrap, next, services), 'bootstrap-missing');
  releases.add(bootstrap.version);
  tags.set(next.version, bootstrap.sourceCommit);
  assert.throws(() => baselineState(bootstrap, next, services), /different source commit/);
  assert.throws(() => baselineState(bootstrap, { ...next, sourceCommit: 'bad' }, services), /outside main/);
  tags.delete(next.version);
  releases.add(next.version);
  assert.throws(() => baselineState(bootstrap, next, services), /no corresponding Git tag/);
});

test('a previously published tarball only repairs missing GitHub metadata on retry', () => {
  for (const failure of ['createTag', 'createRelease'] as const) {
    const { services, calls } = fixture();
    const registry = new Map([[bootstrap.version, bootstrap]]);
    registry.set(next.version, next); // npm publish succeeded once.
    const failing = {
      ...services,
      [failure]: () => {
        throw new Error('GitHub unavailable');
      },
    };
    assert.throws(() => ensureReleaseMetadata(next, failing), /GitHub unavailable/);
    const latest = registry.get(next.version)!;
    assert.equal(baselineState(bootstrap, latest, services), 'repair');
    ensureReleaseMetadata(latest, services);
    assert.deepEqual(calls, ['tag:0.1.1', 'release:0.1.1']);
    assert.equal(baselineState(bootstrap, latest, services), 'ready');
    assert.equal(registry.size, 2);
    ensureReleaseMetadata(latest, services);
    assert.equal(calls.length, 2);
  }
});

function registryClock() {
  let elapsed = 0;
  return {
    now: () => elapsed,
    async wait(ms: number) {
      elapsed += ms;
    },
  };
}

test('waits for the registry tarball and for latest after npm accepts a publish', async () => {
  const clock = registryClock();
  let tarballReads = 0;
  const readPublished = () => {
    tarballReads++;
    return clock.now() >= 3 * 60_000 ? next : null;
  };
  const readLatest = () => (clock.now() >= 4 * 60_000 ? next.version : bootstrap.version);

  assert.deepEqual(await waitForPublishedManifest(next, readPublished, readLatest, clock), next);
  assert.equal(clock.now(), 4 * 60_000);
  assert.equal(tarballReads, 7);
});

test('rejects a conflicting registry manifest as soon as the tarball appears', async () => {
  const clock = registryClock();
  const conflict = { ...next, sourceCommit: bootstrap.sourceCommit };
  await assert.rejects(
    waitForPublishedManifest(
      next,
      () => conflict,
      () => bootstrap.version,
      clock,
    ),
    /conflicts with the verified tarball/,
  );
  assert.equal(clock.now(), 0);
});

test('stops waiting when the registry tarball or latest remains unavailable', async () => {
  for (const published of [null, next]) {
    const clock = registryClock();
    assert.equal(
      await waitForPublishedManifest(
        next,
        () => published,
        () => bootstrap.version,
        clock,
      ),
      null,
    );
    assert.equal(clock.now(), 20 * 60_000);
  }
});

const baseline: ReleaseManifest = { ...bootstrap, version: '0.6.0', sourceCommit: 'e'.repeat(40) };
const manual = { GITHUB_EVENT_NAME: 'workflow_dispatch', NPM_RELEASE_MODE: 'publish' };
const scheduled = { GITHUB_EVENT_NAME: 'schedule' };

const defaultMessages = ['feat: new lookup', 'fix: retry lookups', 'docs: document usage'];
const codePaths = ['src/index.ts'];

function releaseRun(t: TestContext, messages = defaultMessages, paths = messages.map(() => codePaths)) {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  for (const command of ['npm', 'git', 'gh']) {
    symlinkSync(fileURLToPath(new URL('./fixtures/release-command.mjs', import.meta.url)), join(bin, command));
  }
  writeFileSync(join(dir, 'writes'), '');
  const statePath = join(dir, 'state.json');
  writeFileSync(
    statePath,
    JSON.stringify({
      head: next.sourceCommit,
      main: next.sourceCommit,
      messages: messages.map((message, index) => ({ message, paths: paths[index] })),
      latest: baseline.version,
      tags: { [bootstrap.version]: bootstrap.sourceCommit, [baseline.version]: baseline.sourceCommit },
      releases: [bootstrap.version, baseline.version],
      registry: { [bootstrap.version]: packedFixture(bootstrap).files, [baseline.version]: packedFixture(baseline).files },
    }),
  );
  let packageCode = messages.length ? 'export const lookup = 2;' : undefined;
  let extraFiles: string[] = [];
  let ticket: string | undefined;
  return {
    configure(patch: Record<string, unknown>) {
      writeFileSync(statePath, JSON.stringify({ ...JSON.parse(readFileSync(statePath, 'utf8')), ...patch }));
    },
    stage(code?: string, extras: string[] = []) {
      packageCode = code;
      extraFiles = extras;
    },
    run(mode: '--publish' | '--dry-run', env: Record<string, string>, snapshot?: string) {
      const output = join(dir, 'output');
      const summaryPath = join(dir, 'summary.md');
      rmSync(summaryPath, { force: true });
      writeFileSync(output, '');
      const files = packedFixture({ ...next, version: '0.0.0' }, { code: packageCode, archive: snapshot }).files;
      for (const path of extraFiles) files[path] = 'extra';
      rmSync(join(dir, 'dist-pkg'), { recursive: true, force: true });
      for (const [path, content] of Object.entries(files)) {
        const file = join(dir, 'dist-pkg', path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, content);
      }
      const result = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/release.ts', import.meta.url)), mode], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 15_000,
        env: {
          PATH: [bin, process.env.PATH].join(delimiter),
          GITHUB_ACTIONS: 'true',
          GITHUB_REF: 'refs/heads/main',
          GITHUB_OUTPUT: output,
          GITHUB_STEP_SUMMARY: summaryPath,
          NPM_PACKAGE_NAME: 'catalog-test',
          NPM_RELEASE_ENABLED: 'true',
          NPM_RELEASE_PLAN: ticket ?? '',
          ...env,
        },
      });
      const outputs = readFileSync(output, 'utf8').split('\n');
      if (mode === '--dry-run') ticket = outputs.find((line) => line.startsWith('release-plan='))?.slice('release-plan='.length);
      return {
        ...result,
        summary: existsSync(summaryPath) ? readFileSync(summaryPath, 'utf8') : null,
        actionable: outputs.includes('actionable=true'),
        publishable: outputs.includes('publishable=true'),
      };
    },
    writes: () => readFileSync(join(dir, 'writes'), 'utf8').trim().split('\n').filter(Boolean),
  };
}

test('the release CLI permits writes only for scheduled runs or an explicit manual publish on main', (t) => {
  const release = releaseRun(t);
  for (const env of [
    { GITHUB_EVENT_NAME: 'push' },
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_EVENT_NAME: 'workflow_dispatch' },
    { ...manual, NPM_RELEASE_MODE: 'preview' },
    { ...manual, GITHUB_REF: 'refs/heads/topic' },
    { ...manual, NPM_RELEASE_ENABLED: 'false' },
    { ...manual, NPM_RELEASE_ENABLED: 'TRUE' },
    { ...scheduled, NPM_PACKAGE_NAME: '' },
    { ...scheduled, GITHUB_ACTIONS: 'false' },
  ]) {
    const result = release.run('--publish', env);
    assert.equal(result.status, 1, JSON.stringify(env));
    assert.match(result.stderr, /Live publication requires|Manual publication requires/);
    assert.equal(result.actionable, false);
  }
  for (const env of [
    { GITHUB_EVENT_NAME: 'workflow_dispatch' },
    { ...manual, NPM_RELEASE_MODE: 'preview', GITHUB_REF: 'refs/heads/topic' },
    { ...manual, NPM_RELEASE_ENABLED: 'false' },
  ]) {
    const result = release.run('--dry-run', env);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.actionable, true);
    assert.equal(result.publishable, false);
    assert.match(result.stdout, /0\.7\.0/);
  }
  assert.deepEqual(release.writes(), []);
  const rejected = release.run('--dry-run', { ...manual, GITHUB_REF: 'refs/heads/topic' });
  assert.equal(rejected.status, 1);
  assert.equal(rejected.actionable, false);
});

test('manual publication batches feature, fix and docs commits once, and the next weekly run skips', (t) => {
  const release = releaseRun(t);
  const plan = release.run('--dry-run', manual);
  assert.equal(plan.status, 0, plan.stderr);
  assert.equal(plan.actionable, true);
  assert.equal(plan.publishable, true);
  assert.deepEqual(release.writes(), []);
  const published = release.run('--publish', manual);
  assert.equal(published.status, 0, published.stderr);
  assert.deepEqual(release.writes(), ['publish:0.7.0', 'tag:0.7.0', 'release:0.7.0']);
  const repeated = release.run('--dry-run', scheduled);
  assert.equal(repeated.status, 0, repeated.stderr);
  assert.match(repeated.stdout, /No releasable commits or changed catalog data/);
  assert.equal(release.writes().length, 3);
});

test('an unchanged week skips and a changed snapshot alone publishes a patch', (t) => {
  const release = releaseRun(t, []);
  const unchanged = release.run('--dry-run', scheduled);
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.equal(unchanged.actionable, false);
  assert.match(unchanged.summary!, /Decision: Skip release/);
  assert.doesNotMatch(unchanged.summary!, /Proposed version/);
  const snapshot = 'b'.repeat(64);
  const plan = release.run('--dry-run', scheduled, snapshot);
  assert.equal(plan.publishable, true);
  assert.match(plan.summary!, /Proposed version: 0\.6\.1 \(patch bump\)/);
  assert.match(plan.summary!, /Catalog data hash changed/);
  assert.match(plan.summary!, /## Pending commits\n\nNone\./);
  assert.match(plan.summary!, /Traficom snapshot: 2026-09-30/);
  const published = release.run('--publish', scheduled, snapshot);
  assert.equal(published.status, 0, published.stderr);
  assert.deepEqual(release.writes(), ['publish:0.6.1', 'tag:0.6.1', 'release:0.6.1']);
  const repeated = release.run('--dry-run', scheduled, snapshot);
  assert.equal(repeated.status, 0, repeated.stderr);
  assert.equal(repeated.actionable, false);
});

test('publication rechecks main after verification and rejects failed validation and invalid baselines', (t) => {
  const release = releaseRun(t);
  release.configure({ invalidCommit: baseline.sourceCommit });
  const invalid = release.run('--dry-run', scheduled);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /outside this build's history/);
  assert.equal(invalid.actionable, false);
  assert.equal(release.run('--publish', scheduled).status, 1);
  release.configure({ invalidCommit: '', failSmoke: true });
  assert.equal(release.run('--dry-run', scheduled).publishable, true);
  const invalidTarball = release.run('--publish', scheduled);
  assert.equal(invalidTarball.status, 1);
  assert.match(invalidTarball.stderr, /Final package smoke check failed/);
  release.configure({ failSmoke: false, advanceMain: 'f'.repeat(40) });
  const superseded = release.run('--publish', manual);
  assert.equal(superseded.status, 1);
  assert.match(superseded.stderr, /no longer the current main commit/);
  const stalePlan = release.run('--dry-run', scheduled);
  assert.equal(stalePlan.status, 1);
  assert.equal(stalePlan.actionable, false);
  assert.equal(stalePlan.publishable, false);
  assert.deepEqual(release.writes(), []);
});

test('a later run repairs GitHub metadata after npm accepts a publish, while preview makes no writes', (t) => {
  const release = releaseRun(t);
  release.configure({ failRelease: true });
  assert.equal(release.run('--dry-run', scheduled).publishable, true);
  const interrupted = release.run('--publish', scheduled);
  assert.equal(interrupted.status, 1);
  assert.deepEqual(release.writes(), ['publish:0.7.0', 'tag:0.7.0']);
  release.configure({ failRelease: false });
  const preview = release.run('--dry-run', { ...manual, NPM_RELEASE_MODE: 'preview' });
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /requires GitHub metadata reconciliation/);
  assert.match(preview.summary!, /Decision: Repair metadata/);
  assert.doesNotMatch(preview.summary!, /Proposed version/);
  assert.equal(preview.actionable, true);
  assert.equal(release.writes().length, 2);
  assert.equal(release.run('--dry-run', manual).publishable, true);
  const repaired = release.run('--publish', manual);
  assert.equal(repaired.status, 0, repaired.stderr);
  assert.deepEqual(release.writes(), ['publish:0.7.0', 'tag:0.7.0', 'release:0.7.0']);
  assert.equal(release.run('--dry-run', scheduled).status, 0);
  assert.equal(release.writes().length, 3);
});

test('a demo-only feature cannot inflate a later package fix or snapshot patch', (t) => {
  const release = releaseRun(t, ['feat: polish demos (#69)', 'fix: retry the catalog lookup'], [['demo/main.ts', 'demo/search.ts'], codePaths]);
  release.stage();
  const unchanged = release.run('--dry-run', scheduled);
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.equal(unchanged.actionable, false);

  const snapshot = release.run('--dry-run', scheduled, 'b'.repeat(64));
  assert.equal(snapshot.status, 0, snapshot.stderr);
  assert.match(snapshot.stdout, /0\.6\.1/);
  assert.match(snapshot.stdout, /Catalog data hash changed/);

  release.stage('export const lookup = 2;');
  const fixed = release.run('--dry-run', scheduled);
  assert.equal(fixed.status, 0, fixed.stderr);
  assert.match(fixed.stdout, /0\.6\.1/);
  assert.match(fixed.stdout, /fix: retry the catalog lookup — contributes a patch bump/);
  assert.match(fixed.stdout, /feat: polish demos .* — accompanying change/);
});

test('unsupported or missing comparison inputs block a plan', (t) => {
  const release = releaseRun(t);
  release.stage('export const lookup = 2;', ['extra/runtime.bin']);
  const unknown = release.run('--dry-run', scheduled);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unrecognized packed file extra\/runtime\.bin/);
  assert.match(unknown.summary!, /Decision: Blocked/);
  assert.match(unknown.summary!, /comparison unavailable/);
  assert.doesNotMatch(unknown.summary!, /Proposed version/);
  assert.equal(unknown.publishable, false);
  release.stage('export const lookup = 2;');
  release.configure({ registry: { [bootstrap.version]: packedFixture(bootstrap).files, [baseline.version]: { 'package.json': '{}' } } });
  const incomplete = release.run('--dry-run', scheduled);
  assert.equal(incomplete.status, 1);
  assert.equal(incomplete.publishable, false);
});

test('release planning rejects missing or invalid npm tarball names', (t) => {
  const release = releaseRun(t);
  for (const stagedPackResult of [[], [{}], [{ filename: null }], [{ filename: '../staged.tgz' }]]) {
    release.configure({ stagedPackResult });
    const result = release.run('--dry-run', scheduled);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Expected exactly one npm tarball/);
    assert.equal(result.publishable, false);
  }
  assert.deepEqual(release.writes(), []);
});

test('publication rejects changes to the planned artifact or baseline', (t) => {
  const release = releaseRun(t);
  assert.equal(release.run('--dry-run', scheduled).publishable, true);
  release.stage('export const lookup = 3;');
  const changed = release.run('--publish', scheduled);
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /changed since planning/);

  assert.equal(release.run('--dry-run', scheduled).publishable, true);
  release.configure({ changeArtifact: true });
  const changedAfterSmoke = release.run('--publish', scheduled);
  assert.equal(changedAfterSmoke.status, 1);
  assert.match(changedAfterSmoke.stderr, /final verified tarball differs/);

  release.configure({ changeArtifact: false, advanceLatest: bootstrap.version });
  const changedBaseline = release.run('--publish', scheduled);
  assert.equal(changedBaseline.status, 1);
  assert.match(changedBaseline.stderr, /latest baseline changed during verification/);
  assert.deepEqual(release.writes(), []);
});

test('read-only, scheduled and publishing runs report the same mixed release decision', (t) => {
  const release = releaseRun(t, ['feat: new lookup (#42)', 'fix: retry lookups', 'docs: document usage', 'chore: update CI']);
  const snapshot = 'b'.repeat(64);
  const readOnly = release.run('--dry-run', { ...manual, NPM_RELEASE_MODE: 'preview' }, snapshot);
  assert.equal(readOnly.status, 0, readOnly.stderr);
  assert.equal(readOnly.summary, readOnly.stdout);
  assert.match(readOnly.summary!, /Writes: This invocation makes no release writes/);
  assert.match(readOnly.summary!, /Verified baseline: 0\.6\.0 \(commit: e{40}\)/);
  assert.match(readOnly.summary!, /Candidate: refs\/heads\/main \(commit: c{40}\)/);
  assert.match(readOnly.summary!, /Data hash: v1:[a-f0-9]{64} → v1:[a-f0-9]{64} \(changed\)/);
  assert.match(readOnly.summary!, /Register archive: changed/);
  assert.match(readOnly.summary!, /Commit messages require a minor bump/);
  assert.match(
    readOnly.summary!,
    /feat: new lookup \(\[#42\]\(https:\/\/github\.com\/jonime\/fi-vehicle-catalog\/pull\/42\)\) — contributes a minor bump/,
  );
  assert.match(readOnly.summary!, /fix: retry lookups — contributes a patch bump/);
  assert.match(readOnly.summary!, /docs: document usage — accompanying change/);
  assert.match(readOnly.summary!, /chore: update CI — accompanying change/);
  assert.match(readOnly.summary!, /## Features.*## Bug fixes and performance.*## Documentation.*## Maintenance/s);
  assert.equal(readOnly.publishable, false);
  assert.deepEqual(release.writes(), []);
  const unauthorized = release.run('--publish', manual, snapshot);
  assert.equal(unauthorized.status, 1);
  assert.match(unauthorized.summary!, /changed since planning/);
  assert.deepEqual(release.writes(), []);

  const weeklyPlan = release.run('--dry-run', scheduled, snapshot);
  assert.equal(weeklyPlan.publishable, true);
  assert.deepEqual(release.writes(), []);
  const published = release.run('--publish', scheduled, snapshot);
  assert.equal(published.status, 0, published.stderr);
  for (const result of [readOnly, weeklyPlan, published]) assert.match(result.summary!, /Proposed version: 0\.7\.0 \(minor bump\)/);
  assert.deepEqual(release.writes(), ['publish:0.7.0', 'tag:0.7.0', 'release:0.7.0']);
});

test('missing baseline, unclassified changes and disabled publication are visible in the summary', (t) => {
  const release = releaseRun(t, ['chore: refactor the lookup']);
  const unclassified = release.run('--dry-run', scheduled);
  assert.equal(unclassified.status, 0, unclassified.stderr);
  assert.match(unclassified.summary!, /Decision: Review required/);
  assert.match(unclassified.summary!, /changed: client\/index\.js/);
  assert.doesNotMatch(unclassified.summary!, /Proposed version/);
  assert.equal(unclassified.publishable, false);

  const missing = release.run('--dry-run', { ...scheduled, NPM_PACKAGE_NAME: '' });
  assert.equal(missing.status, 0, missing.stderr);
  assert.match(missing.summary!, /Decision: Blocked/);
  assert.match(missing.summary!, /Verified baseline: Unavailable/);
  assert.match(missing.summary!, /Bootstrap missing/);
  assert.doesNotMatch(missing.summary!, /Proposed version/);

  const disabled = release.run('--dry-run', { ...scheduled, NPM_RELEASE_ENABLED: 'false' }, 'b'.repeat(64));
  assert.equal(disabled.status, 0, disabled.stderr);
  assert.match(disabled.summary!, /Publication is disabled/);
  assert.match(disabled.summary!, /Proposed version: 0\.6\.1 \(patch bump\)/);
  assert.equal(disabled.publishable, false);
  assert.deepEqual(release.writes(), []);
});

test('summary escapes commit text, retains PR links and bounds long lists', (t) => {
  const release = releaseRun(t, [
    'feat: [link](https://elsewhere.test) <img> @someone _text_ (#12)',
    ...Array.from({ length: 40 }, (_, i) => 'docs: extra item ' + i + ' ' + '*'.repeat(400)),
  ]);
  release.stage(
    'export const lookup = 2;',
    Array.from({ length: 41 }, (_, i) => `client/item-${i}.js`),
  );
  const preview = release.run('--dry-run', { ...manual, NPM_RELEASE_MODE: 'preview' });
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.summary!, /12 more paths/);
  assert.match(preview.summary!, /full packed-file comparison/);
  assert.match(preview.stdout, /Full packed-file comparison[\s\S]*client\/item-40\.js/);
  assert.match(preview.summary!, /\\\[link\\\].*&#60;img&#62; &#64;someone \\_text\\_/);
  assert.doesNotMatch(preview.summary!, /\[link\]\(|<img>|@someone/);
  assert.match(preview.summary!, /\[#12\]\(https:\/\/github\.com\/jonime\/fi-vehicle-catalog\/pull\/12\)/);
  assert.match(preview.summary!, /11 more commits\. See the full source comparison/);
  assert.match(preview.summary!, /compare\/e{40}\.\.\.c{40}/);
  assert.ok(Buffer.byteLength(preview.summary!) < 40_000);
  assert.deepEqual(release.writes(), []);
});

test('an absent or unwritable job summary path leaves the CLI and job outputs usable', (t) => {
  const release = releaseRun(t);
  const local = release.run('--dry-run', { ...scheduled, GITHUB_STEP_SUMMARY: '' });
  assert.equal(local.status, 0, local.stderr);
  assert.match(local.stdout, /Proposed version: 0\.7\.0/);
  const unwritable = release.run('--dry-run', { ...scheduled, GITHUB_STEP_SUMMARY: 'absent-parent/summary.md' });
  assert.equal(unwritable.status, 0, unwritable.stderr);
  assert.equal(unwritable.publishable, true);
  assert.match(unwritable.stderr, /Could not write the GitHub Actions job summary/);
  assert.equal(unwritable.stdout, local.stdout);
  assert.deepEqual(release.writes(), []);
});
