import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { experiment } from './jobs.mjs';
import { report } from './report.mjs';
import { play } from './engine.mjs';

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '42' },
    rounds: { type: 'string' },
    matches: { type: 'string', default: '0' },
    players: { type: 'string' },
    suite: { type: 'boolean' },
    out: { type: 'string', default: 'reports' },
    workers: { type: 'string', default: '2' },
    replay: { type: 'string' },
  },
});
function integer(key, value, max) {
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n > max) throw new Error('Invalid --' + key);
  return n;
}
function players(levels) {
  if (
    !Array.isArray(levels) ||
    levels.length !== 4 ||
    levels.some((x) => !['easy', 'medium', 'hard'].includes(x))
  ) {
    throw new Error('Expected four comma-separated levels: easy, medium or hard');
  }
  return levels;
}
if (values.replay) {
  const r = JSON.parse(readFileSync(values.replay, 'utf8'));
  console.log(play(r.seed, players(r.levels), r.match, r.rotation, r.dealer));
} else {
  if (values.suite && values.players) throw new Error('Choose --suite or --players');
  const levels = players((values.players ?? 'hard,hard,hard,hard').split(','));
  const seed = integer('seed', values.seed, 0xffffffff);
  const matches = integer('matches', values.matches, 100000);
  const rounds = integer('rounds', values.rounds ?? (matches ? '0' : '10000'), 1000000);
  const workers = integer('workers', values.workers, 8);
  if (!workers || (!rounds && !matches)) throw new Error('Specify positive sample and worker counts');
  const out = resolve(values.out);
  const results = await experiment({ levels, seed, rounds, matches, out, workers, suite: values.suite });
  const summary = report(out, results);
  console.table(summary.rows);
  console.log('Reports:', out);
}
