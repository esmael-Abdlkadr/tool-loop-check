// Makes random conversations and looks for the smallest one that breaks each rule.
import fc from 'fast-check';
import { play, playReload } from './play.ts';
import { RELOAD_RULE, RULES } from './rules.ts';
import type { Message, Event, ReloadTalk, Sdk, Talk } from './types.ts';

export const SEED = 20261227;

const ask = fc.record({
  id: fc.constantFrom('own', 'call_0', 'call_1', 'none'),
  say: fc.constantFrom('approve', 'decline'),
  tool: fc.constantFrom('works', 'works', 'fails'),
});
const talks = fc.record({
  answers: fc.array(fc.array(ask, { minLength: 1, maxLength: 3 }), { minLength: 1, maxLength: 3 }),
  stop: fc.option(fc.record({ during: fc.constantFrom('model', 'card', 'tool'), at: fc.nat({ max: 3 }) }), { nil: null, freq: 3 }),
}) as fc.Arbitrary<Talk>;
// A reload has only 36 different cases, so all of them are played, smallest first.
const RELOADS: ReloadTalk[] = [0, 1, 2].flatMap((before) => [0, 1, 2].flatMap((after) => [true, false].flatMap((serverKept) => (
  (['approve', 'decline'] as const).map((sayAgain) => ({ before, after, serverKept, sayAgain }))))))
  .sort((a, b) => a.before + a.after - b.before - b.after);

export interface Failure { why: string; talk: unknown; events: Event[]; messages: Message[] | null }
export interface Cell { state: 'passed' | 'failed' | 'not available'; tried: number; failure?: Failure }

// fast-check makes a failing conversation smaller and smaller until nothing more can be removed.
async function smallest<T, R extends { events: Event[]; messages: Message[] | null }>(from: fc.Arbitrary<T>, runs: number, seed: number,
  run: (talk: T) => Promise<R>, check: (talk: T, played: R) => string | null): Promise<Cell> {
  const result = await fc.check(fc.asyncProperty(from, async (talk) => check(talk, await run(talk)) === null), { seed, numRuns: runs });
  if (!result.failed) {
    return { state: 'passed', tried: result.numRuns };
  }
  const talk = (result.counterexample as [T])[0];
  const played = await run(talk);
  const why = check(talk, played);
  if (!why) {
    throw new Error('A failure did not happen again. The check is not stable.');
  }
  return { state: 'failed', tried: result.numRuns, failure: { why, talk, events: played.events, messages: played.messages } };
}

async function everyReload(sdk: Sdk): Promise<Cell> {
  for (const [index, talk] of RELOADS.entries()) {
    const played = await playReload(sdk, talk);
    const why = RELOAD_RULE.check(talk, played);
    if (why) {
      return { state: 'failed', tried: index + 1, failure: { why, talk, events: played.events, messages: played.messages } };
    }
  }
  return { state: 'passed', tried: RELOADS.length };
}

export async function checkVersion(sdk: Sdk, runs: number, seed = SEED): Promise<Record<string, Cell>> {
  const cells: Record<string, Cell> = {};
  for (const [key, rule] of Object.entries(RULES)) {
    cells[key] = await smallest(talks, runs, seed, (talk) => play(sdk, talk), (_talk, played) => rule.check(played));
  }
  const probe = await playReload(sdk, { before: 0, after: 0, serverKept: true, sayAgain: 'approve' });
  cells['reload'] = probe.resumeAsked
    ? await everyReload(sdk)
    : { state: 'not available', tried: 0 };
  return cells;
}
