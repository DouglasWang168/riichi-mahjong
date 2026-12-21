import type { AIView } from './view';
import type { Tile } from '../types/mahjong';
import { isSimple, windToCode } from '../core/tiles';

export const weights = {
  easy: { safety: 0.12, value: 0.12, speed: 1 },
  medium: { safety: 0.55, value: 0.65, speed: 1 },
  hard: { safety: 1, value: 1, speed: 1 },
};

export function placement(v: AIView) {
  const final = v.level === 'hard' && v.round === 'south' && v.number === 4;
  const ahead = v.foes.filter(
    (p) => p.score > v.self.score || (p.score === v.self.score && p.id < v.self.id),
  );
  const gap = ahead.length ? Math.min(...ahead.map((p) => p.score)) - v.self.score : 0;
  return {
    rank: ahead.length + 1,
    final,
    protect: final && !ahead.length,
    chase: final && ahead.length === 3,
    needed: Math.max(0, gap + 100 - v.sticks * 1000 - v.honba * 300),
  };
}

export function valueHonor(v: AIView, code: number) {
  return code >= 51 || code === windToCode(v.self.wind) || code === windToCode(v.round);
}

// Estimate viable yaku routes and a conservative ron value, not a scoring oracle.
export function handValue(v: AIView, tiles: Tile[], open: boolean) {
  const counts = new Uint8Array(54);
  const suits = [0, 0, 0, 0];
  let bonus = 0,
    simples = 0,
    yakuhai = 0,
    triples = 0,
    pairs = 0;
  for (const t of tiles) {
    const c = t.code;
    if (++counts[c] === 3) {
      triples++;
      if (valueHonor(v, c)) yakuhai++;
    }
    if (counts[c] === 2) pairs++;
    if (isSimple(c)) {
      simples++;
    }
    if (c < 40) suits[Math.floor(c / 10)]++;
    for (const d of v.dora) if (d === c) bonus++;
    if (t.isAka) bonus++;
  }
  const flush = suits.filter((n) => n > 0).length === 1;
  const tanyao = simples === tiles.length;
  const route =
    yakuhai + Number(tanyao) + (flush ? (open ? 2 : 3) : 0) + (triples >= 3 && pairs >= 4 ? 2 : 0);
  const han = bonus + route + Number(!open);
  const points = han >= 8 ? 16000 : han >= 6 ? 12000 : han >= 5 ? 8000 : 1000 * 2 ** Math.max(0, han - 1);
  return { points: points * (v.self.wind === 'east' ? 1.5 : 1), bonus, route, yakuhai, flush, tanyao };
}

export type Strategy = 'ATTACK' | 'BALANCED' | 'DEFEND' | 'FULL_FOLD';

export function pushFold(v: AIView, shanten: number, points: number, outs: number): Strategy {
  const threats = v.foes.filter((p) => p.riichi || (v.remaining < 20 && p.open >= 2)).length;
  if (!threats || v.level === 'easy') return 'ATTACK';
  const pos = placement(v);
  if (pos.chase) return 'ATTACK';
  if (v.level === 'medium') return shanten >= 2 ? 'DEFEND' : 'BALANCED';
  if (pos.protect && (shanten > 0 || threats > 1)) return 'FULL_FOLD';
  if (shanten >= 2 || (shanten > 0 && threats >= 2) || (shanten > 0 && v.remaining <= 8)) return 'FULL_FOLD';
  if (shanten === 0 && points >= 7700 && outs >= 4) return 'ATTACK';
  if (threats >= 2 || (shanten > 0 && points < 3900)) return 'DEFEND';
  return 'BALANCED';
}
