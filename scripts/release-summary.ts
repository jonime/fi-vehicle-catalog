import { appendFileSync } from 'node:fs';
import type { comparePackages } from './package-comparison.ts';
import type { ReleaseManifest } from './release.ts';

export const summaryListLimit = 30;

export function markdownText(value: string, limit = 240) {
  const clean = value.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ');
  const bounded = clean.length > limit ? clean.slice(0, limit) + '…' : clean;
  return bounded
    .replace(/[&<>@]/g, (character) => '&#' + character.charCodeAt(0) + ';')
    .replace(/[\\`*_[\]~|]/g, '\\$&')
    .replace(/^(?:#{1,6}(?=\s|$)|[-+](?=\s)|\d+[.)](?=\s))/, (prefix) => prefix.replace(/[^\d]/g, '\\$&'))
    .replace(/\b(https?|ftp):\/\//gi, '$1&#58;//')
    .replace(/\bwww\./gi, 'www&#46;');
}

export function repositoryUrl(repo: string) {
  return /^[\w.-]+\/[\w.-]+$/.test(repo) ? 'https://github.com/' + repo : null;
}

export function commitBullet(subject: string, repo: string, limit?: number) {
  const pr = / \(#(\d{1,12})\)$/.exec(subject);
  const url = repositoryUrl(repo);
  if (!pr || !url) return markdownText(subject, limit);
  return markdownText(subject.slice(0, pr.index), limit) + ` ([#${pr[1]}](${url}/pull/${pr[1]}))`;
}

export interface ReleaseSummary {
  repo: string;
  name?: string;
  ref?: string;
  head?: string;
  staged?: ReleaseManifest;
  baseline?: Partial<ReleaseManifest>;
  changes?: ReturnType<typeof comparePackages>;
  pending?: string[];
  writePolicy: string;
  outcome: string;
  reason?: string;
  action?: string;
  proposal?: { version: string; bump: string; notes: string };
}

function value(text?: string | null) {
  return text ? markdownText(text) : 'Unavailable';
}

export function emitReleaseSummary(summary: ReleaseSummary) {
  const { baseline, staged, changes, pending, proposal } = summary;
  const snapshot = staged?.snapshotDate;
  const lines = [
    '# npm release plan',
    '',
    `- Package: ${value(summary.name)}`,
    `- Verified baseline: ${value(baseline?.version)} (commit: ${value(baseline?.sourceCommit)})`,
    `- Candidate: ${value(summary.ref)} (commit: ${value(summary.head)})`,
    `- Traficom snapshot: ${value(typeof snapshot === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(snapshot) ? snapshot : null)}`,
    `- Data hash: ${value(baseline?.dataHash)} → ${value(staged?.dataHash)} (${changes ? (changes.dataChanged ? 'changed' : 'unchanged') : 'comparison unavailable'})`,
    `- Register archive: ${changes ? (changes.snapshotChanged ? 'changed' : 'unchanged') : 'Unavailable'}`,
    `- Writes: ${summary.writePolicy}`,
    '',
    `**Decision: ${summary.outcome}**`,
  ];
  if (proposal) lines.push('', `Proposed version: ${value(proposal.version)} (${value(proposal.bump)} bump).`);
  if (summary.reason) lines.push('', markdownText(summary.reason));
  if (summary.action) lines.push('', summary.action);

  lines.push('', '## Packed changes', '');
  if (changes) {
    for (const [label, files] of [
      ['Package code, declarations and runtime settings', changes.code],
      ['Catalog data', changes.data],
    ] as const) {
      lines.push(`- ${label}: ${files.length}`);
      for (const { path, change } of files.slice(0, summaryListLimit)) lines.push(`  - ${change}: ${markdownText(path)}`);
      if (files.length > summaryListLimit) lines.push(`  - … ${files.length - summaryListLimit} more paths.`);
    }
  } else {
    lines.push('Unavailable.');
  }

  lines.push('', '## Pending commits', '');
  if (!pending) lines.push('Unavailable.');
  else if (!pending.length) lines.push('None.');
  else lines.push(...pending);
  if (proposal?.notes) lines.push('', '## Draft release notes', '', proposal.notes);

  const url = repositoryUrl(summary.repo);
  if (url && /^[a-f0-9]{40}$/.test(baseline?.sourceCommit ?? '') && /^[a-f0-9]{40}$/.test(summary.head ?? '')) {
    lines.push('', `[Full source comparison](${url}/compare/${baseline?.sourceCommit}...${summary.head})`);
  }
  const truncatedPaths = changes && (changes.code.length > summaryListLimit || changes.data.length > summaryListLimit);
  if (truncatedPaths) lines.push('', 'See the plan log for the full packed-file comparison.');
  lines.push('', 'A later publish request recalculates the plan against current main, npm latest and the current snapshot.');

  const markdown = lines.join('\n') + '\n';
  process.stdout.write(markdown);
  if (truncatedPaths) {
    console.log('\nFull packed-file comparison', JSON.stringify({ code: changes.code, data: changes.data }, null, 2));
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
    } catch {
      console.warn('Could not write the GitHub Actions job summary. The release plan is available in the log.');
    }
  }
}
