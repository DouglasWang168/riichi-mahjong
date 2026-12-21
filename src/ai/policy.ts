import type { AIView } from './view';
import type { Meld } from '../types/mahjong';
import { getYakuOptions } from '../core/yakuDetector';
import { calculateShanten } from '../core/handAnalyzer';
import { rankDiscards, type Ranking } from './ukeire';
import { dangerTotal } from './defense';
import { placement, valueHonor } from './strategy';

export function declare(v: AIView, ranking: Ranking) {
  const best = ranking.candidates[0];
  if (!best || !v.actions.some((a) => a.type === 'riichi' && a.tile?.id === best.tile.id)) return false;
  if (v.level === 'easy') return true;
  if (!best.outs || ranking.strategy === 'FULL_FOLD') return false;
  if (v.level === 'medium') return !best.furiten && best.outs >= 2;
  const pos = placement(v);
  const hand13 = [...v.self.hand, ...(v.draw ? [v.draw] : [])]
    .filter((t) => t.id !== best.tile.id)
    .map((t) => t.code);
  // A closed hand may have different yaku on each side of a wait.
  let dama = Infinity;
  for (const winTile of best.draws) {
    const options = getYakuOptions({
      hand13,
      winTile,
      melds: v.self.melds,
      player: v.self,
      roundWind: v.round,
      winType: 'ron',
      isFirstDraw: false,
      isChankan: false,
      isHaitei: false,
      isRinshan: false,
      turnCount: 0,
    });
    dama = Math.min(dama, Math.max(0, ...options.map((o) => o.yakuList.reduce((n, y) => n + y.han, 0))));
  }
  if (best.furiten && !pos.chase) return false;
  if (dama > 0 && (pos.protect || (dama + best.bonus >= 5 && !pos.chase))) return false;
  if (pos.chase) return true;
  if (ranking.strategy === 'DEFEND' && (best.outs < 5 || best.risk > 60)) return false;
  return best.outs !== 1 || v.remaining <= 12;
}

export function kan(v: AIView, type: 'ankan' | 'kakan') {
  if (!v.draw || v.self.isRiichi || v.remaining <= 0) return;
  for (const action of v.actions) {
    if (action.type !== type || !action.tile) continue;
    const c = action.tile.code;
    if (v.level === 'easy') return c;
    if (v.foes.some((p) => p.riichi) || v.remaining < 8 || placement(v).protect) continue;
    const all = [...v.self.hand, v.draw];
    const rest = all.filter((t) => t.code !== c).map((t) => t.code);
    const count = v.self.melds.length + Number(type === 'ankan');
    if (
      calculateShanten(rest, count) <=
      calculateShanten(
        all.map((t) => t.code),
        v.self.melds,
      )
    )
      return c;
  }
}

// Avoid immediately discarding the called tile or swapping the end of a sequence.
export function forbiddenAfterCall(m: Meld) {
  if (!m.calledTile || (m.type !== 'chi' && m.type !== 'pon')) return [];
  const c = m.calledTile.code;
  const limits = [c];
  if (m.type === 'chi') {
    if (m.tiles.every((t) => t.code >= c) && c % 10 <= 6) limits.push(c + 3);
    if (m.tiles.every((t) => t.code <= c) && c % 10 >= 4) limits.push(c - 3);
  }
  return limits;
}

export function claim(v: AIView, code: number) {
  const playerIndex = v.self.id;
  const pass = { type: 'skip' as const, playerIndex };
  if (v.actions.some((a) => a.type === 'ron')) return { type: 'ron' as const, playerIndex };
  if (v.self.isRiichi || !v.remaining) return pass;
  const before = calculateShanten(
    v.self.hand.map((t) => t.code),
    v.self.melds,
  );
  const threats = v.foes.some((p) => p.riichi);
  if (threats && before >= 2 && v.level !== 'easy' && !placement(v).chase) return pass;
  let best: { type: 'chi' | 'pon' | 'minkan'; playerIndex: number; combo?: number[] } | undefined;
  let score = -Infinity;
  for (const a of v.actions) {
    if (!a.tile || a.tile.code !== code) continue;
    if (a.type === 'minkan') {
      if (!threats && v.remaining >= 8 && (v.level === 'easy' || (valueHonor(v, code) && before <= 1))) {
        best = { type: 'minkan', playerIndex };
        score = 6;
      }
      continue;
    }
    if (a.type !== 'chi' && a.type !== 'pon') continue;
    for (const pair of a.type === 'chi' ? (a.chiCombos ?? []) : [[code, code]]) {
      const hand = v.self.hand.slice();
      const group = pair.map(
        (c) =>
          hand.splice(
            hand.findIndex((t) => t.code === c),
            1,
          )[0],
      );
      const meld: Meld = { type: a.type, tiles: [a.tile, ...group], calledFrom: 3, calledTile: a.tile };
      const melds = [...v.self.melds, meld];
      if (
        calculateShanten(
          hand.map((t) => t.code),
          melds.length,
        ) >= before
      )
        continue;
      const next = rankDiscards(v, hand, melds, forbiddenAfterCall(meld)).candidates[0];
      if (!next || next.shanten >= before || (next.shanten === 0 && !next.outs)) continue;
      if (v.level !== 'easy') {
        if (!next.route || (threats && dangerTotal(v, next.tile.code) > 50)) continue;
        if (
          v.level === 'hard' &&
          !v.self.melds.length &&
          !next.yakuhai &&
          next.shanten > 0 &&
          !placement(v).protect &&
          !next.flush
        )
          continue;
      }
      const merit = next.utility - next.shanten * 20;
      if (merit > score) {
        score = merit;
        best = { type: a.type, playerIndex, combo: a.type === 'chi' ? pair : undefined };
      }
    }
  }
  return best ?? pass;
}
