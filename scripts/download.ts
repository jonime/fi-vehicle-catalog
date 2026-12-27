import { createHash } from 'node:crypto';
import { appendFileSync, createWriteStream, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { archive, metadata } from './build-info.ts';
import type { CatalogSource } from '../src/types.ts';

const URL_ = 'https://opendata.traficom.fi/Content/Ajoneuvorekisteri.zip';

type Snapshot = CatalogSource & { etag?: string };

async function fetchRegister(method: 'HEAD' | 'GET'): Promise<Response> {
  const maxAttempts = 3;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(URL_, { method }).catch((error: unknown) => {
      if (!(error instanceof TypeError) || attempt === maxAttempts) throw error;
      console.warn(`${method} ${URL_} failed: ${error.message}`);
      return null;
    });

    if (response?.ok) return response;
    if (response) {
      await response.body?.cancel();
      const error = `${method} ${URL_} -> ${response.status}`;
      if (attempt === maxAttempts || ![408, 500, 502, 503, 504].includes(response.status)) {
        throw new Error(error);
      }
      console.warn(error);
    }

    console.warn(`Retrying Traficom ${method} (${attempt + 1}/${maxAttempts})`);
    await delay(2000 * attempt);
  }
}

function responseMetadata({ headers }: Response) {
  const size = Number(headers.get('content-length'));
  const etag = headers.get('etag');
  return {
    url: URL_,
    size: Number.isSafeInteger(size) && size > 0 ? size : null,
    lastModified: headers.get('last-modified') ?? 'unknown',
    ...(etag ? { etag } : {}),
  };
}

function cachedSnapshot(file: string, source: string): Snapshot | undefined {
  try {
    const snapshot: Snapshot | null = JSON.parse(readFileSync(source, 'utf8'));
    const size = statSync(file, { throwIfNoEntry: false })?.size;
    if (size && snapshot?.url === URL_ && snapshot.size === size && typeof snapshot.lastModified === 'string') return snapshot;
  } catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return undefined;
}

export async function downloadRegister(root = '.') {
  const file = join(root, archive);
  const source = join(root, metadata);
  const head = responseMetadata(await fetchRegister('HEAD'));
  const cached = cachedSnapshot(file, source);
  if (
    cached &&
    (head.size === null || cached.size === head.size) &&
    (head.etag
      ? cached.etag === head.etag
      : head.size !== null && Number.isFinite(Date.parse(head.lastModified)) && cached.lastModified === head.lastModified)
  ) {
    console.log(`Cached (${cached.size} bytes, ${cached.lastModified})`);
    return cached;
  }

  console.log(`Downloading Traficom archive (${head.lastModified})`);
  mkdirSync(dirname(file), { recursive: true });
  const temporary = mkdtempSync(join(dirname(file), 'traficom-'));
  const temporaryArchive = join(temporary, 'archive.zip');
  const temporaryMetadata = join(temporary, 'source.json');
  try {
    const response = await fetchRegister('GET');
    if (!response.body) throw new Error(`GET ${URL_} returned no response body`);
    const downloaded = responseMetadata(response);
    await pipeline(Readable.fromWeb(response.body as never), createWriteStream(temporaryArchive));
    const size = statSync(temporaryArchive).size;
    if (!size || (downloaded.size !== null && downloaded.size !== size)) throw new Error('Download size mismatch');

    // Use the GET validators in case Traficom changed the archive after the HEAD request.
    const snapshot = { ...downloaded, size };
    writeFileSync(temporaryMetadata, JSON.stringify(snapshot, null, 2));
    // An interrupted replacement must never leave the old metadata paired with the new archive.
    rmSync(source, { force: true });
    renameSync(temporaryArchive, file);
    renameSync(temporaryMetadata, source);
    return snapshot;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

export function snapshotCacheKey({ url, etag, lastModified, size }: Snapshot) {
  const validator = etag ? ['etag', etag] : ['last-modified', lastModified];
  if (!etag && !Number.isFinite(Date.parse(lastModified))) return '';
  return createHash('sha256')
    .update(JSON.stringify([url, validator, size]))
    .digest('hex');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const snapshot = await downloadRegister();
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `snapshot=${snapshotCacheKey(snapshot)}\n`);
}
