import type { GameState, Tile } from '../types/mahjong';
import { publicView } from '../ai/view';
import { forbiddenAfterCall } from '../ai/policy';
import { rankDiscards, ukeire } from '../ai/ukeire';
import { explainRoutes, ronPreview } from './hintValue';
import { Shape } from './shape';
import { getTileShort } from './tiles';

export const tileName = (t: Tile) => (t.isAka ? '赤' : '') + getTileShort(t.code);
export const distance = (n: number) => (n === 0 ? '听牌' : n + ' 向听');

export function getDiscardAdvice(state: GameState) {
  if (
    state.currentPlayerIndex !== 0 ||
    !['player_turn', 'meld_discard'].includes(state.phase) ||
    state.players[0].isRiichi ||
    state.availableActions.some((a) => a.type === 'tsumo')
  )
    return null;

  // Keep hints consistent across difficulty levels. Only public information is used.
  const view = publicView(state, 0, state.availableActions);
  view.level = 'hard';
  const { self, draw, seen, foes, dora } = view;
  const tiles = draw ? [...self.hand, draw] : self.hand;
  const last = self.melds.at(-1);
  const forbidden = !draw && last ? forbiddenAfterCall(last) : [];
  const { candidates, strategy } = rankDiscards(view, tiles, self.melds, forbidden);
  const best = candidates[0];
  if (!best) return null;

  const lost = (t: Tile) => Number(!!t.isAka) + dora.filter((c) => c === t.code).length;
  const loss = lost(best.tile);
  const threats = foes.filter((p) => p.riichi || (view.remaining < 20 && p.open >= 2));
  function describe(option: typeof best) {
    // The CPU skips ukeire for slower defensive choices. The player still needs the real count.
    const kept = tiles.filter((t) => t.id !== option.tile.id);
    const remaining = kept.map((t) => t.code);
    const { draws, outs } = ukeire(new Shape(remaining, self.melds.length), seen, option.shanten);
    const safety = !threats.length
      ? '暂无立直或晚巡多副露对手'
      : !option.risk
        ? '对当前威胁家均为现物'
        : option.risk < 35
          ? '估计风险较低'
          : option.risk < 70
            ? '估计风险中等'
            : '估计风险较高';
    return {
      ...option,
      routes: explainRoutes(view, kept, option.tile),
      ron: option.shanten === 0 ? ronPreview(view, kept, option.tile, draws, state.doraIndicators) : null,
      outs,
      safety,
      loss: lost(option.tile),
      effective: draws.map((code) => ({ code, visible: seen[code], left: 4 - seen[code] })),
    };
  }
  const pick = describe(best);
  const other = loss ? candidates.find((c) => lost(c.tile) < loss) : candidates[1];
  const alternative = other && describe(other);
  const reason = !alternative
    ? '当前可选的舍牌中综合得分最高'
    : pick.shanten < alternative.shanten
      ? '优先缩短到听牌的距离'
      : pick.risk < alternative.risk && (strategy === 'FULL_FOLD' || strategy === 'DEFEND')
        ? '优先降低放铳风险'
        : pick.outs > alternative.outs && pick.shanten === alternative.shanten
          ? '同向听时有更多有效进张'
          : pick.bonus > alternative.bonus
            ? '保留更多宝牌'
            : pick.risk < alternative.risk
              ? '这张牌的估计风险更低'
              : '综合考虑进张、后续改良和手牌价值';
  return { pick, alternative, reason, visible: seen[pick.tile.code], threats: threats.length };
}
export type Advice = NonNullable<ReturnType<typeof getDiscardAdvice>>;
