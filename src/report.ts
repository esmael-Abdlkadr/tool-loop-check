// npm run report           turns the results into one page, docs/index.html
import { readFileSync, writeFileSync } from 'node:fs';
import type { Event, Played } from './types.ts';

const read = (file: string) => JSON.parse(readFileSync(new URL(`../results/${file}`, import.meta.url), 'utf8'));
const { runs, mainCommit, titles, versions, cells, compare } = read('results.json');
const broken: { what: string; caughtBy: string[]; why: string | null }[] = read('broken.json');
const safe = (text: unknown) => String(text).replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const number = (value: number) => value.toLocaleString('en-US');

const say = (event: Event) => {
  const id = 'id' in event && event.id ? ` <code>${safe(event.id)}</code>` : '';
  switch (event.what) {
    case 'model asked': return 'The page asks the model what to do next.';
    case 'card approved': return `The visitor says yes to order ${event.order}. Its id is${id}.`;
    case 'card declined': return `The visitor says no to order ${event.order}.`;
    case 'order sent': return `Order ${event.order} is sent to the shop.`;
    default: return safe(event.what);
  }
};
const resultsOf = (played: Played) => (played.messages ?? []).filter(({ role }) => role === 'tool')
  .map(({ toolCallId, content }) => `<li><code>${safe(toolCallId)}</code> ${safe(content)}</li>`).join('');
const side = (version: string, note: string) => {
  const played: Played = compare[version];
  return `<section><h3>${version}</h3><ol>${played.events.map((event) => `<li>${say(event)}</li>`).join('')}</ol>
<div class="end"><p>What the model reads at the end:</p><ul>${resultsOf(played)}</ul><p><strong>${note}</strong></p></div></section>`;
};
const word: Record<string, string> = { passed: 'Pass', failed: 'Fail', 'not available': 'Not there yet' };
const rows = Object.entries(titles).map(([key, title]) => `<tr><th scope="row">${safe(title)}</th>${versions.map((version: string) => {
  const { state } = cells[version][key];
  return `<td class="${state.replace(' ', '-')}">${word[state]}</td>`;
}).join('')}</tr>`).join('\n');
const mainPasses = Object.values(cells.main as Record<string, { state: string }>).every(({ state }) => state === 'passed');
if (!mainPasses || !compare) {
  throw new Error('The words on this page expect main to pass and 0.1.26 to fail. Read the results and write the page again.');
}
const missed = broken.filter(({ caughtBy }) => !caughtBy.length);

writeFileSync(new URL('../docs/index.html', import.meta.url), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Testing the tool loop of AI Connect</title>
<style>
body { max-width: 860px; margin: 0 auto; padding: 40px 20px 72px; font: 17px/1.6 system-ui, sans-serif; color: #1b1b1b; background: #fff; }
h1 { font-size: 30px; line-height: 1.25; margin: 0 0 12px; } h2 { font-size: 21px; margin: 44px 0 8px; } h3 { font-size: 17px; margin: 0 0 6px; }
p { margin: 0 0 12px; } code { font: 0.9em ui-monospace, Menlo, monospace; background: #f1f1f1; padding: 1px 4px; }
.scroll { overflow-x: auto; } table { border-collapse: collapse; width: 100%; font-size: 15px; }
th, td { border-bottom: 1px solid #ddd; padding: 9px 10px 9px 0; text-align: left; vertical-align: top; } tbody th { font-weight: 400; min-width: 230px; }
.passed { color: #17692f; } .failed { color: #b3261e; font-weight: 700; } .not-available { color: #6b6b6b; }
.sides { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 16px; } ol, ul { padding-left: 22px; margin: 0 0 12px; }
.js .sides li.later, .js .end.later { visibility: hidden; } .end { border-top: 1px solid #ddd; padding-top: 10px; }
button { font: inherit; padding: 6px 14px; margin-right: 8px; border: 1px solid #555; background: #fff; color: inherit; border-radius: 4px; cursor: pointer; }
button:disabled { opacity: .4; cursor: default; } button:focus-visible { outline: 3px solid #3b6fd4; outline-offset: 2px; }
html:not(.js) .buttons { display: none; } @media (max-width: 640px) { .sides { grid-template-columns: 1fr; } }
</style></head><body>
<h1>I tested AI Connect's tool loop with ${number(runs)} random conversations. The newest code passed every rule.</h1>
<p>The same tests fail on versions 0.1.23 to 0.1.26. There, two orders in one chat could have the same id. TensorPass fixed this in 0.1.27.</p>
<p>By <a href="https://github.com/esmael-Abdlkadr">Esmael Abdlkadr</a>. This is my own project, not an official TensorPass page. The code is <a href="https://github.com/esmael-Abdlkadr/tool-loop-check">on GitHub</a>.</p>

<h2>The results</h2>
<p>A pretend model asks for orders, a pretend visitor says yes, says no or presses Stop, and the real AI Connect code runs in the middle.</p>
<div class="scroll"><table><thead><tr><th scope="col">Rule</th>${versions.map((version: string) => `<th scope="col">${version}</th>`).join('')}</tr></thead>
<tbody>
${rows}
</tbody></table></div>
<p style="margin-top:12px">"main" is commit <code>${mainCommit}</code>, the newest code on 27 December 2026. The first four rules use the same ${number(runs)} conversations on every version, and stop at the first failure. The reload rule has only ${cells.main.reload.tried} possible cases, so I ran all of them.</p>

<h2>The smallest chat that shows the bug</h2>
<p>The model asks for order 1, then for order 2, and calls both of them <code>call_0</code>. Here is the same chat on two versions.</p>
<div class="buttons"><button id="back">Back</button><button id="next">Next step</button><button id="all">Show all</button></div>
<div class="sides">
${side('0.1.26', 'Both results say call_0. The id no longer tells which order a result belongs to.')}
${side('0.1.27', 'The second order got its own id, so each result has one order.')}
</div>

<h2>Can these tests really fail?</h2>
<p>I broke copies of the newest code on purpose, to see if the rules notice.</p>
<table><thead><tr><th scope="col">What I broke</th><th scope="col">Noticed?</th></tr></thead><tbody>
${broken.map(({ what, caughtBy, why }) => `<tr><th scope="row">${safe(what)}</th><td>${caughtBy.length ? `Yes. ${safe(why)}` : 'No'}</td></tr>`).join('\n')}
</tbody></table>
${missed.length ? '<p style="margin-top:12px">The last one was not noticed because AI Connect checks for Stop in more than one place. When I removed one check, another one still stopped the chat.</p>' : ''}

<h2>What I got wrong, and what this does not test</h2>
<ul>
<li>My first version of the id rule was wrong. It failed the newest code when a model repeats an id inside one answer. AI Connect handles that on purpose and says so in its code, so I fixed my rule.</li>
<li>I read the docs and the code before I wrote the tests, so I knew that ids can repeat. I did not find this bug blind.</li>
<li>No real AI model is used. This tests the code around the model, not how a real model behaves.</li>
<li>Auto approval, "Always approve in this chat" and real MCP servers are not tested yet.</li>
</ul>
<script>
document.documentElement.classList.add('js');
const lists = [...document.querySelectorAll('.sides ol')].map((list) => [...list.children]);
const last = Math.max(...lists.map((list) => list.length)) + 1;
let step = 1;
const get = (id) => document.getElementById(id);
function show() {
  lists.forEach((list) => list.forEach((item, index) => item.classList.toggle('later', index >= step)));
  document.querySelectorAll('.end').forEach((end) => end.classList.toggle('later', step < last));
  get('back').disabled = step <= 1; get('next').disabled = get('all').disabled = step >= last;
}
get('next').onclick = () => { step += 1; show(); }; get('back').onclick = () => { step -= 1; show(); };
get('all').onclick = () => { step = last; show(); };
step = last; show();
</script>
</body></html>
`);
console.log('docs/index.html is ready.');
