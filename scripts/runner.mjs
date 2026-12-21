import { play, stats } from './engine.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const scenarios = {
  easy: ['easy', 'easy', 'easy', 'easy'],
  medium: ['medium', 'medium', 'medium', 'medium'],
  hard: ['hard', 'hard', 'hard', 'hard'],
  vsMedium: ['hard', 'medium', 'medium', 'medium'],
  vsEasy: ['hard', 'easy', 'easy', 'easy'],
};

function add(a, b) {
  for (const k of Object.keys(a)) {
    if (k === 'ranks') b.ranks.forEach((n, i) => (a.ranks[i] += n));
    else a[k] += b[k];
  }
}

export function run({ levels, seed, count, match, out, name }) {
  const seats = levels.map(stats);
  const blocks = [];
  const rotate = new Set(levels).size > 1;
  for (let i = 0; i < count; ) {
    const block = levels.map(stats);
    const size = Math.min(rotate ? 4 : 1, count - i);
    const sample = rotate ? i / 4 : i;
    const wallSeed = (seed + sample) >>> 0;
    for (let rotation = 0; rotation < size; rotation++) {
      try {
        const results = play(wallSeed, levels, match, rotation, sample % 4);
        results.forEach((r, j) => {
          add(block[j], r);
          add(seats[j], r);
        });
      } catch (error) {
        const dir = join(out, 'failures');
        mkdirSync(dir, { recursive: true });
        const file = join(dir, name + '-' + wallSeed + '-' + rotation + '.json');
        writeFileSync(file, JSON.stringify({ reason: error.message, ...error.replay }, null, 2));
        throw new Error('Replay: ' + file + ' — ' + error.message);
      }
    }
    blocks.push(block.map((r) => [r.net / size, r.ranks.reduce((n, x, k) => n + x * (k + 1), 0) / size]));
    i += size;
    if (i % 1000 === 0) console.log(name, i, '/', count);
  }
  return { name, levels, seed, count, match, seats, blocks };
}
