import { existsSync } from 'node:fs';
import type { Sdk } from './types.ts';

// Tool approval arrived in 0.1.23, so the rules mean nothing before it.
export const PUBLISHED = ['0.1.23', '0.1.24', '0.1.25', '0.1.26', '0.1.27'];
// The newest code is pinned to one commit, so everyone gets the same result.
export const MAIN_COMMIT_FULL = '291a1cb6565d8ce4f81eadaf563d2d18144a8810';
export const MAIN_COMMIT = MAIN_COMMIT_FULL.slice(0, 7);
export const MAIN = new URL('../.cache/main/packages/core/src/', import.meta.url);

export async function load(version: string): Promise<Sdk> {
  if (version !== 'main') {
    return await import(`aiconnect-${version}`) as Sdk;
  }
  if (!existsSync(MAIN)) {
    throw new Error('Run `npm run setup` first. It downloads the newest AI Connect code.');
  }
  return await import(new URL('index.ts', MAIN).href) as Sdk;
}
