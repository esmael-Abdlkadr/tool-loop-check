// npm run broken           breaks copies of the newest code on purpose, and shows which rules notice
// A test that never fails proves nothing, so each rule has to go red at least once here.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { checkVersion } from './check.ts';
import type { Sdk } from './types.ts';
import { MAIN } from './versions.ts';

interface Break { name: string; what: string; edits: [file: string, from: string, to: string][] }
const CALL = 'tools.callTool(call.name, call.arguments, callOptions)';
const BREAKS: Break[] = [
  { name: 'decline-is-yes', what: 'A declined order counts as a yes',
    edits: [['approval/approvalGate.ts', 'return answer === EXPIRED ? EXPIRED : readApprovalAnswer(request, answer);',
      "return answer === EXPIRED ? EXPIRED : answer === 'decline' ? 'approve' : readApprovalAnswer(request, answer);"]] },
  { name: 'sent-twice', what: 'Each order is sent twice',
    edits: [['toolLoopCalls.ts', CALL, `(${CALL}.catch(() => {}), ${CALL})`]] },
  { name: 'shared-ids', what: 'Two orders may share one id',
    edits: [['toolLoop.ts', 'withUniqueCallIds(response.message, sent)', 'response.message']] },
  { name: 'stop-ignored', what: 'Stop does nothing',
    edits: [['toolLoop.ts', 'const run = startRun(options);', 'const run = startRun({ ...options, signal: undefined });']] },
  { name: 'reload-sends-again', what: 'After a reload, the running order is sent again',
    edits: [['toolLoopCalls.ts', `resumed ?? ${CALL}`, CALL]] },
  { name: 'one-stop-check-removed', what: 'One of the Stop checks is removed',
    edits: [['toolLoop.ts', '    // A run stopped once a tool returned, as from `onToolResult`, reads no catalog and asks the model nothing more.\n    run.signal?.throwIfAborted();\n', '']] },
];

const results = [];
for (const { name, what, edits } of BREAKS) {
  const copy = new URL(`../.cache/broken/${name}/`, import.meta.url);
  rmSync(copy, { recursive: true, force: true });
  cpSync(MAIN, copy, { recursive: true });
  for (const [file, from, to] of edits) {
    const path = new URL(file, copy);
    const code = readFileSync(path, 'utf8');
    if (code.split(from).length !== 2) {
      throw new Error(`${name}: the code to break was not found exactly once in ${file}`);
    }
    writeFileSync(path, code.replace(from, () => to));
  }
  const cells = await checkVersion(await import(new URL('index.ts', copy).href) as Sdk, 1000);
  const caughtBy = Object.keys(cells).filter((key) => cells[key]!.state === 'failed');
  results.push({ name, what, caughtBy, why: caughtBy[0] ? cells[caughtBy[0]]!.failure!.why : null });
  console.log(`${caughtBy.length ? 'caught    ' : 'NOT caught'}  ${what}${caughtBy.length ? `  (rules: ${caughtBy.join(', ')})` : ''}`);
}
writeFileSync(new URL('../results/broken.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`);
