import assert from 'node:assert/strict';
import test from 'node:test';
import { packageDataHash } from '../scripts/package-data.ts';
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
const next: ReleaseManifest = { version: '0.1.1', sourceCommit: 'c'.repeat(40), dataHash: 'v1:' + 'd'.repeat(64) };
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
