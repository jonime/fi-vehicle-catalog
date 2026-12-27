import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { archive, metadata } from '../scripts/build-info.ts';
import { downloadRegister, snapshotCacheKey } from '../scripts/download.ts';

const firstDate = 'Wed, 14 Oct 2026 10:00:00 GMT';
const secondDate = 'Thu, 15 Oct 2026 10:00:00 GMT';

function register(t: TestContext, initialHeaders: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'traficom-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const headers: Record<string, string> = { 'content-length': '3', ...initialHeaders };
  const remote = { headers, body: 'old', getHeaders: undefined as HeadersInit | undefined };
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, { method }: { method: string }) => {
    requests.push(method);
    return new Response(method === 'HEAD' ? null : remote.body, {
      headers: method === 'HEAD' ? remote.headers : (remote.getHeaders ?? remote.headers),
    });
  });
  return { root, remote, requests, download: () => downloadRegister(root) };
}

test('a matching ETag skips the GET and a changed ETag replaces a same-size archive', async (t) => {
  const { root, remote, requests, download } = register(t, { etag: '"first"', 'last-modified': firstDate });
  const first = await download();
  assert.match(snapshotCacheKey(first), /^[0-9a-f]{64}$/);
  assert.deepEqual(await download(), first);
  assert.deepEqual(requests, ['HEAD', 'GET', 'HEAD']);

  remote.headers.etag = '"second"';
  remote.body = 'new';
  assert.notEqual(snapshotCacheKey(await download()), snapshotCacheKey(first));
  assert.equal(readFileSync(join(root, archive), 'utf8'), 'new');
  assert.deepEqual(requests.slice(-2), ['HEAD', 'GET']);
});

test('Last-Modified and size are required to reuse an archive without an ETag', async (t) => {
  const { root, remote, requests, download } = register(t, { 'last-modified': firstDate });
  const first = await download();
  assert.equal(Object.hasOwn(first, 'etag'), false);
  assert.equal(snapshotCacheKey(await download()), snapshotCacheKey(first));
  assert.deepEqual(requests, ['HEAD', 'GET', 'HEAD']);
  remote.headers['last-modified'] = secondDate;
  assert.notEqual(snapshotCacheKey(await download()), snapshotCacheKey(first));

  writeFileSync(join(root, archive), 'x');
  await download();
  assert.deepEqual(requests.slice(-2), ['HEAD', 'GET']);
  remote.headers['last-modified'] = 'unknown';
  assert.equal(snapshotCacheKey(await download()), '');
  await download();
  assert.deepEqual(requests.slice(-4), ['HEAD', 'GET', 'HEAD', 'GET']);
});

test('a failed replacement preserves the previous cache and a successful GET supplies its own validators', async (t) => {
  const { root, remote, download } = register(t, { etag: '"first"', 'last-modified': firstDate });
  const first = await download();
  remote.headers.etag = '"second"';
  remote.body = 'x';
  await assert.rejects(download(), /Download size mismatch/);
  assert.equal(readFileSync(join(root, archive), 'utf8'), 'old');
  assert.deepEqual(JSON.parse(readFileSync(join(root, metadata), 'utf8')), first);

  remote.getHeaders = { ...remote.headers, etag: '"third"' };
  remote.body = 'new';
  assert.equal((await download()).etag, '"third"');
});
