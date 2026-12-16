import { createWriteStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';

const URL_ = 'https://opendata.traficom.fi/Content/Ajoneuvorekisteri.zip';
const OUT = '.cache/Ajoneuvorekisteri.zip';
mkdirSync('.cache', { recursive: true });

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

const head = await fetchRegister('HEAD');
const size = Number(head.headers.get('content-length'));
const lastModified = head.headers.get('last-modified') ?? 'unknown';

if (existsSync(OUT) && statSync(OUT).size === size) {
  console.log(`Cached (${size} bytes, ${lastModified})`);
} else {
  console.log(`Downloading ${size} bytes (${lastModified})`);
  const res = await fetchRegister('GET');
  if (!res.body) throw new Error(`GET ${URL_} returned no response body`);
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(OUT));
  if (statSync(OUT).size !== size) throw new Error('Download size mismatch');
}
writeFileSync('.cache/source.json', JSON.stringify({ url: URL_, lastModified, size }, null, 2));
