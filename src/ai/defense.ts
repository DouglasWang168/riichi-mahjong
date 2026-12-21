import type { AIView, Opponent } from './view';
import { isHonor } from '../core/tiles';

// Heuristic danger, not a calibrated probability. Genbutsu is opponent-specific.
export function danger(v: AIView, foe: Opponent, c: number): number {
  if (foe.river.includes(c)) return 0;
  const late = v.remaining < 20;
  const threat = foe.riichi ? 1 : v.level === 'hard' && foe.open >= 2 && late ? 0.55 : 0;
  if (!threat) return 0;
  let risk = 70;
  if (v.level !== 'easy') {
    if (isHonor(c)) risk = [80, 65, 34, 8, 2][v.seen[c]];
    else {
      const rank = c % 10;
      let lanes = 0;
      // Each lane describes a possible two-sided sequence containing c.
      for (const dir of [-1, 1]) {
        const end = rank + 3 * dir;
        if (end < 1 || end > 9 || foe.river.includes(c + 3 * dir)) continue;
        const blocked = Math.max(v.seen[c + dir], v.seen[c + 2 * dir]);
        lanes += v.level !== 'hard' ? 1 : blocked === 4 ? 0 : blocked === 3 ? 0.45 : 1;
      }
      risk = (rank === 1 || rank === 9 ? 12 : 29) + 31 * lanes;
    }
  }
  if (v.level === 'hard' && v.dora.includes(c)) risk += 15;
  return threat * risk * (late ? 1.12 : 1) * (foe.wind === 'east' ? 1.12 : 1);
}

export function dangerTotal(v: AIView, code: number) {
  let sum = 0;
  for (const foe of v.foes) sum += danger(v, foe, code);
  return sum;
}
