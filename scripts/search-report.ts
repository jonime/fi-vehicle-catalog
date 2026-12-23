import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { SelectionMode } from '../src/client.ts';
import { createVehicleSearch } from '../src/search.ts';
import type { SelectorEntry, VehicleSearchResult } from '../src/search.ts';
import type { CatalogIndex } from '../src/types.ts';

const modes = ['model', 'family', 'hybrid'] as const;

interface SearchQuery {
  query: string;
  selection: SelectionMode;
  category: 'documented' | 'exploratory';
  reason: string;
}

export interface SearchQueryFixture {
  positive: readonly (SearchQuery & { expected: VehicleSearchResult })[];
  negative: readonly SearchQuery[];
}

interface RankResult {
  rank: number | 'miss' | 'unavailable';
}

function summarize(results: readonly RankResult[]) {
  const unavailable = results.filter(({ rank }) => rank === 'unavailable').length;
  const eligible = results.length - unavailable;
  const first = results.filter(({ rank }) => rank === 1).length;
  const topThree = results.filter(({ rank }) => typeof rank === 'number' && rank <= 3).length;
  return {
    eligible,
    unavailable,
    first: { hits: first, fraction: eligible ? first / eligible : null },
    topThree: { hits: topThree, fraction: eligible ? topThree / eligible : null },
  };
}

export function evaluateSearchQueries(selector: readonly SelectorEntry[], fixture: SearchQueryFixture) {
  const searches = {
    model: createVehicleSearch(selector),
    family: createVehicleSearch(selector, { selection: 'family' }),
    hybrid: createVehicleSearch(selector, { selection: 'hybrid' }),
  };
  const positive = fixture.positive.map((example) => {
    const { expected, selection, query } = example;
    const choices = searches[selection](query);
    const available = selector.some(
      ({ name, models, families }) => name === expected.make && (selection === 'model' ? models : (families ?? models)).includes(expected.model),
    );
    const index = choices.findIndex(({ make, model }) => make === expected.make && model === expected.model);
    const rank: RankResult['rank'] = !available ? 'unavailable' : index < 0 ? 'miss' : index + 1;
    return { ...example, rank, choices };
  });
  const negative = fixture.negative.map((example) => {
    const choices = searches[example.selection](example.query);
    return { ...example, passed: choices.length === 0, choices };
  });
  return {
    positive,
    negative,
    overall: summarize(positive),
    byMode: modes.map((selection) => ({ selection, ...summarize(positive.filter((example) => example.selection === selection)) })),
  };
}

function readInput(path: string, recovery: string) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`Missing ${path}. ${recovery}`);
    throw error;
  }
}

function runReport() {
  const regenerate = 'Run npm run build:if-stale && npm run split from the repository root with the cached register.';
  const selectorJson = readInput('dist/data/selector.json', regenerate);
  const { source } = JSON.parse(readInput('dist/data/index.json', regenerate)) as CatalogIndex;
  const fixtureJson = readInput('test/fixtures/search-queries.json', 'Restore the checked-in query fixture and run from the repository root.');
  const report = evaluateSearchQueries(JSON.parse(selectorJson) as SelectorEntry[], JSON.parse(fixtureJson) as SearchQueryFixture);
  const digest = (input: string) => createHash('sha256').update(input).digest('hex');
  const score = ({ hits, fraction }: ReturnType<typeof summarize>['first'], eligible: number) =>
    fraction === null ? `${hits}/${eligible} (unavailable)` : `${hits}/${eligible} (${(fraction * 100).toFixed(1)}%)`;
  const pair = ({ make, model }: VehicleSearchResult) => JSON.stringify([make, model]);
  const results = (choices: readonly VehicleSearchResult[]) => choices.map(pair).join(', ') || '(none)';

  console.log(`Traficom snapshot: ${source.url} | Last-Modified: ${source.lastModified} | ${source.size} bytes`);
  console.log(`Selector SHA-256: ${digest(selectorJson)}`);
  console.log(`Hand-written query fixture SHA-256: ${digest(fixtureJson)}`);
  console.log('\nPositive cases');
  for (const [label, { eligible, unavailable, first, topThree }] of [
    ['overall', report.overall] as const,
    ...report.byMode.map((summary) => [summary.selection, summary] as const),
  ]) {
    console.log(
      `${label}: ${eligible} eligible, ${unavailable} unavailable, first ${score(first, eligible)}, top three ${score(topThree, eligible)}`,
    );
  }
  for (const { category, selection, query, expected, reason, rank, choices } of report.positive) {
    const outcome = typeof rank === 'number' ? `rank ${rank}` : rank;
    console.log(`[${category}, ${selection}] ${JSON.stringify(query)} → ${pair(expected)}: ${outcome} (${reason})`);
    if (rank !== 1) console.log(`  Returned: ${results(choices)}`);
  }

  const passed = report.negative.filter((example) => example.passed).length;
  console.log(`\nExpected empty results: ${passed}/${report.negative.length} passed`);
  for (const { category, selection, query, reason, passed, choices } of report.negative) {
    console.log(`[${category}, ${selection}] ${JSON.stringify(query)}: ${passed ? 'pass' : 'fail'} (${reason})`);
    if (!passed) console.log(`  Returned: ${results(choices)}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runReport();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
