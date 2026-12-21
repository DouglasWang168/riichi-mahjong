import type { PlayerState, Wind } from '../types/mahjong';

export const windOrder: Wind[] = ['east', 'south', 'west', 'north'];

export function windName(wind: Wind) {
  return '东南西北'[windOrder.indexOf(wind)];
}

export function claimedDiscards(players: PlayerState[]) {
  // The river is the complete discard history, including tiles now in melds.
  const claimed = new Map<string, string>();
  for (const p of players) {
    for (const m of p.melds) {
      if (!m.calledTile) continue;
      const call = m.type === 'chi' ? '吃' : m.type === 'minkan' ? '杠' : '碰';
      claimed.set(m.calledTile.id, windName(p.wind) + call);
    }
  }
  return claimed;
}
