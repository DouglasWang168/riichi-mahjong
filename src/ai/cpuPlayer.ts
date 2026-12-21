// Engine adapter. Strategic code receives only AIView and engine-authorized moves.
import type { GameState } from '../types/mahjong';
import { getAvailableActionsForTurn, type ClaimResult } from '../core/gameEngine';
import { publicView, type AIView } from './view';
import { rankDiscards, type Ranking } from './ukeire';
import { claim, declare, forbiddenAfterCall, kan } from './policy';

export interface CPUDecision {
  action: 'discard' | 'tsumo' | 'riichi' | 'ankan' | 'kakan';
  tileId?: string;
  tileCode?: number;
}

function viewForTurn(state: GameState, seat: number) {
  const actions = state.availableActions.length
    ? state.availableActions
    : getAvailableActionsForTurn(state, seat);
  return publicView(state, seat, actions);
}

function rank(v: AIView) {
  const last = v.self.melds.at(-1);
  const forbidden = !v.draw && last ? forbiddenAfterCall(last) : [];
  return rankDiscards(v, v.draw ? [...v.self.hand, v.draw] : v.self.hand, v.self.melds, forbidden);
}

export function chooseTileToDiscard(state: GameState, seat: number) {
  const v = viewForTurn(state, seat);
  if (v.self.isRiichi) return v.draw?.id ?? '';
  return rank(v).candidates[0]?.tile.id ?? '';
}

export function chooseRiichiDiscard(state: GameState, seat: number) {
  const v = viewForTurn(state, seat);
  const ranking = rank(v);
  return declare(v, ranking) ? ranking.candidates[0].tile.id : null;
}

export function decideCPUTurn(state: GameState, seat: number, debug?: (r: Ranking) => void): CPUDecision {
  const v = viewForTurn(state, seat);
  if (v.actions.some((a) => a.type === 'tsumo')) return { action: 'tsumo' };
  if (v.self.isRiichi && v.draw) return { action: 'discard', tileId: v.draw.id };
  for (const action of ['kakan', 'ankan'] as const) {
    const tileCode = kan(v, action);
    if (tileCode) return { action, tileCode };
  }
  const ranking = rank(v);
  debug?.(ranking);
  const tileId = ranking.candidates[0]?.tile.id;
  return { action: declare(v, ranking) ? 'riichi' : 'discard', tileId };
}

export function decideCPUClaim(state: GameState, seat: number, code: number, from: number): ClaimResult {
  if (from === seat || state.lastDiscardPlayer !== from) return { type: 'skip', playerIndex: seat };
  return claim(publicView(state, seat, state.pendingActions[seat]), code);
}
