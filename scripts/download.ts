import { createWriteStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const URL_ = 'https://opendata.traficom.fi/Content/Ajoneuvorekisteri.zip';
const OUT = '.cache/Ajoneuvorekisteri.zip';
mkdirSync('.cache', { recursive: true });

const head = await fetch(URL_, { method: 'HEAD' });
if (!head.ok) throw new Error(`HEAD ${URL_} -> ${head.status}`);
const size = Number(head.headers.get('content-length'));
const lastModified = head.headers.get('last-modified') ?? 'unknown';

if (existsSync(OUT) && statSync(OUT).size === size) {
  console.log(`Cached (${size} bytes, ${lastModified})`);
} else {
  console.log(`Downloading ${size} bytes (${lastModified})`);
  const res = await fetch(URL_);
  if (!res.ok || !res.body) throw new Error(`GET ${URL_} -> ${res.status}`);
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(OUT));
  if (statSync(OUT).size !== size) throw new Error('Download size mismatch');
}
writeFileSync('.cache/source.json', JSON.stringify({ url: URL_, lastModified, size }, null, 2));
