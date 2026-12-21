import type { ActionOption, Difficulty, GameState, PlayerState, Tile, Wind } from '../types/mahjong';
import { getDoraFromIndicator } from '../core/tiles';

export interface Opponent {
  id: number;
  score: number;
  wind: Wind;
  riichi: boolean;
  river: number[];
  open: number;
}

// The engine adapter is the only boundary allowed to see a GameState.
export interface AIView {
  self: PlayerState;
  level: Difficulty;
  draw?: Tile;
  foes: Opponent[];
  remaining: number;
  round: Wind;
  number: number;
  honba: number;
  sticks: number;
  dora: number[];
  seen: Uint8Array;
  actions: ActionOption[];
}

export function publicView(state: GameState, seat: number, actions: ActionOption[]): AIView {
  const self = state.players[seat];
  const draw = state.currentPlayerIndex === seat ? state.drawnTile : undefined;
  const seen = new Uint8Array(54);
  const foes: Opponent[] = [];
  for (const p of state.players) {
    const river = p.discards.map((t) => t.code);
    for (const code of river) seen[code]++;
    for (const m of p.melds) {
      // The called tile is already in the original player's river.
      for (const t of m.tiles) if (t.id !== m.calledTile?.id) seen[t.code]++;
    }
    if (p.id !== seat)
      foes.push({
        id: p.id,
        score: p.score,
        wind: p.wind,
        riichi: p.isRiichi,
        river,
        open: p.melds.filter((m) => m.type !== 'ankan').length,
      });
  }
  for (const t of self.hand) seen[t.code]++;
  if (draw) seen[draw.code]++;
  for (const t of state.doraIndicators) seen[t.code]++;
  return {
    self,
    draw,
    foes,
    actions,
    seen,
    level: self.difficulty ?? 'easy',
    remaining: state.wall.length,
    round: state.roundWind,
    number: state.roundNumber,
    honba: state.honba,
    sticks: state.riichiSticks,
    dora: state.doraIndicators.map((t) => getDoraFromIndicator(t.code)),
  };
}
