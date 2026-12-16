import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

function audit(title: string, flags: string[]) {
  const command = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['audit', '--audit-level=high', '--json', ...flags], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  const { stdout, stderr, status, error, signal } = command;
  let findings: { high?: number; critical?: number } | undefined;
  try {
    findings = JSON.parse(stdout)?.metadata?.vulnerabilities;
  } catch {
    // npm may return plain text or no report if the registry or command fails.
  }
  const validCount = (value: number | undefined) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  const validReport = validCount(findings?.high) && validCount(findings?.critical);
  const high = findings?.high ?? 0;
  const critical = findings?.critical ?? 0;
  const expectedStatus = high + critical > 0 ? 1 : 0;
  const commandFailed = !!error || !!signal || !validReport || status !== expectedStatus;
  const result = commandFailed
    ? `Registry or command failure (exit ${status ?? signal ?? 'unavailable'}).`
    : `${high} high and ${critical} critical vulnerabilities.`;
  console.log(`${title}: ${result}`);
  const details = [stdout?.trim(), stderr?.trim(), error?.message].filter(Boolean).join('\n');
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    const output = details
      .split('\n')
      .map((line) => `    ${line}`)
      .join('\n');
    appendFileSync(summary, `### ${title}\n\n${result}\n\n${output}\n\n`);
  } else if (commandFailed) {
    console.error(details);
  }
  return !commandFailed && expectedStatus === 0;
}

const productionPassed = audit('Production dependencies', ['--omit=dev']);
audit('Full lockfile, including development dependencies', []);
process.exitCode = productionPassed ? 0 : 1;
