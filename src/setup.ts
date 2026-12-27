// npm run setup            downloads the newest AI Connect code at the pinned commit
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MAIN, MAIN_COMMIT_FULL } from './versions.ts';

const folder = fileURLToPath(new URL('../.cache/main/', import.meta.url));
const git = (...args: string[]) => execFileSync('git', ['-C', folder, ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
if (!existsSync(MAIN)) {
  mkdirSync(folder, { recursive: true });
  git('init', '-q');
  git('fetch', '-q', '--depth', '1', 'https://github.com/tensorpass/aiconnect', MAIN_COMMIT_FULL);
  git('checkout', '-q', 'FETCH_HEAD');
}
console.log(`AI Connect ${MAIN_COMMIT_FULL.slice(0, 7)} is ready.`);
