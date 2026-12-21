import { Shape } from '../core/shape';
import { codeToIdx, idxToCode, isTerminalOrHonor } from '../core/tiles';
import { calculateShanten } from '../core/handAnalyzer';
import type { AIView } from './view';
import type { Meld, Tile } from '../types/mahjong';
import { handValue, placement, pushFold, weights } from './strategy';
import { dangerTotal } from './defense';

export function ukeire(shape: Shape, seen: Uint8Array, shanten: number) {
  let outs = 0;
  const draws: number[] = [];
  for (let i = 0; i < 34; i++) {
    const code = idxToCode(i);
    const left = 4 - seen[code];
    if (left > 0 && shape.afterDraw(i) < shanten) {
      outs += left;
      draws.push(code);
    }
  }
  return { outs, draws };
}

// Bounded second step: after up to two improving draws, maximize live waits.
// The discarded tiles remain visible, and the hypothetical draw is consumed.
function continuation(hand: number[], melds: Meld[], seen: Uint8Array, draws: number[]) {
  let weighted = 0,
    count = 0;
  for (const draw of draws.slice(0, 2)) {
    let best = 0;
    const next = [...hand, draw];
    const shape = new Shape(next, melds.length);
    const visible = seen.slice();
    visible[draw]++;
    if (shape.value() === 0) {
      for (const c of new Set(hand)) {
        const i = codeToIdx(c);
        shape.change(i, -1);
        if (shape.value() === 0) best = Math.max(best, ukeire(shape, visible, 0).outs);
        shape.change(i, 1);
      }
    }
    weighted += best * (4 - seen[draw]);
    count += 4 - seen[draw];
  }
  return weighted / Math.max(count, 1);
}

export function rankDiscards(v: AIView, tiles: Tile[], melds = v.self.melds, forbidden: number[] = []) {
  const shape = new Shape(
    tiles.map((t) => t.code),
    melds.length,
  );
  const choices = new Map<number, Tile>();
  for (const t of tiles) {
    if (forbidden.includes(t.code)) continue;
    if (!choices.has(t.code) || !t.isAka) choices.set(t.code, t);
  }
  const options = [];
  let min = 9;
  for (const tile of choices.values()) {
    const i = codeToIdx(tile.code);
    shape.change(i, -1);
    let shanten = shape.value();
    if (shanten === 0 && (melds.length || shape.counts.includes(4))) {
      shanten = calculateShanten(
        tiles.filter((t) => t !== tile).map((t) => t.code),
        melds,
      );
    }
    min = Math.min(min, shanten);
    options.push({ tile, shanten, risk: dangerTotal(v, tile.code) });
    shape.change(i, 1);
  }

  const pos = placement(v);
  const w = weights[v.level];
  const open = melds.some((m) => m.type !== 'ankan');
  const exposed = melds.flatMap((m) => m.tiles);
  const tied = options.filter((o) => o.shanten === min).length;
  const candidates = options.map((o) => {
    const remaining = tiles.filter((t) => t !== o.tile);
    const value = handValue(v, [...remaining, ...exposed], open);
    const best = o.shanten === min;
    const i = codeToIdx(o.tile.code);
    shape.change(i, -1);
    const { outs, draws } = best ? ukeire(shape, v.seen, min) : { outs: 0, draws: [] };
    shape.change(i, 1);
    const second =
      best && v.level === 'hard' && min === 1 && tied > 1 && draws.length <= 4
        ? continuation(
            remaining.map((t) => t.code),
            melds,
            v.seen,
            draws,
          )
        : 0;
    const furiten =
      min === 0 && draws.some((c) => c === o.tile.code || v.self.discards.some((t) => t.code === c));
    const needValue = pos.chase && value.points >= pos.needed;
    const speed = w.speed * (outs + second * 0.6) * (pos.protect ? 1.4 : 1);
    const gain = w.value * (value.bonus * 4 + value.route * 3 + Number(needValue) * 6 - Number(furiten) * 10);
    const utility = speed + gain + Number(isTerminalOrHonor(o.tile.code)) * 0.3;
    return { ...o, ...value, outs, draws, second, furiten, utility, score: 0 };
  });
  const best = candidates.filter((o) => o.shanten === min).sort((a, b) => b.utility - a.utility)[0];
  const strategy = best ? pushFold(v, min, best.points, best.outs) : 'ATTACK';
  for (const o of candidates) {
    const cost = o.shanten - min;
    // Keep minimum shanten unless explicitly defending. Full fold prioritizes safety.
    if (strategy === 'FULL_FOLD') o.score = -o.risk * 1000 - cost * 100 + o.utility;
    else {
      const caution = strategy === 'DEFEND' ? 1.3 : strategy === 'BALANCED' ? 0.65 : 0.26;
      o.score = o.utility - cost * (strategy === 'DEFEND' ? 34 : 1000) - o.risk * caution * w.safety;
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return { strategy, candidates };
}
export type Ranking = ReturnType<typeof rankDiscards>;
