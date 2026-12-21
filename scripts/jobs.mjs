import { Worker } from 'node:worker_threads';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenarios } from './runner.mjs';

export async function experiment({ levels, seed, rounds, matches, out, workers, suite }) {
  mkdirSync(out, { recursive: true });
  const jobs = [];
  for (const [key, players] of Object.entries(suite ? scenarios : { custom: levels })) {
    for (const match of [false, true]) {
      const count = match ? matches : rounds;
      if (!count || (suite && match && !key.startsWith('vs'))) continue;
      jobs.push({ levels: players, name: key + (match ? '-match' : ''), seed, count, match, out });
    }
  }
  const results = [];
  async function consume() {
    while (jobs.length) {
      const job = jobs.shift();
      const result = await new Promise((resolve, reject) => {
        const w = new Worker(new URL('./worker.mjs', import.meta.url), { workerData: job });
        w.once('message', resolve);
        w.once('error', reject);
        w.once('exit', (code) => {
          if (code) reject(new Error('Worker exit ' + code));
        });
      });
      writeFileSync(join(out, job.name + '.json'), JSON.stringify(result));
      results.push(result);
      console.log(
        job.name,
        'complete',
        result.seats.map((r) => r.wins),
      );
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, consume));
  return results.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
