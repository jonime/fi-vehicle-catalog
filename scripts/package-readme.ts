import { readFileSync } from 'node:fs';

/** Render the guide with the same package identity used by the manifest. */
export function packageReadme(values: { name: string; version: string; sourceCommit: string }) {
  const template = readFileSync(new URL('../docs/package-README.md', import.meta.url), 'utf8');
  return template.replace(/\{\{(name|version|sourceCommit)\}\}/g, (_, key: keyof typeof values) => values[key]);
}
