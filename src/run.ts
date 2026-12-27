// npm run check            tests every version and writes results/results.json
import { writeFileSync } from 'node:fs';
import { checkVersion, SEED } from './check.ts';
import { play } from './play.ts';
import { RELOAD_RULE, RULES } from './rules.ts';
import type { Talk } from './types.ts';
import { load, MAIN_COMMIT, PUBLISHED } from './versions.ts';

const runs = Number(process.env['RUNS'] ?? 10000);
const titles = { ...Object.fromEntries(Object.entries(RULES).map(([key, { title }]) => [key, title])), reload: RELOAD_RULE.title };
const versions = [...PUBLISHED, 'main'];
const cells = Object.fromEntries(await Promise.all(versions.map(async (version) => [version, await checkVersion(await load(version), runs)])));

for (const version of versions) {
  console.log(`\n${version === 'main' ? `main (${MAIN_COMMIT})` : version}`);
  for (const [key, cell] of Object.entries(cells[version])) {
    const { state, failure } = cell as { state: string; failure?: { why: string } };
    console.log(`  ${state.padEnd(13)} ${titles[key as keyof typeof titles]}${failure ? `\n${' '.repeat(16)}${failure.why}` : ''}`);
  }
}

// The same small conversation on the last version with the bug and on the first one without it.
const talk = cells['0.1.26'].result.failure?.talk as Talk | undefined;
const compare = talk && { talk, '0.1.26': await play(await load('0.1.26'), talk), '0.1.27': await play(await load('0.1.27'), talk) };
writeFileSync(new URL('../results/results.json', import.meta.url),
  `${JSON.stringify({ seed: SEED, runs, mainCommit: MAIN_COMMIT, titles, versions, cells, compare }, null, 2)}\n`);
