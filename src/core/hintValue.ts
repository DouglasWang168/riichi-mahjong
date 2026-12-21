import type { AIView } from '../ai/view';
import type { Tile } from '../types/mahjong';
import { getTileShort, isSimple, windToCode } from './tiles';
import { getYakuOptions } from './yakuDetector';
import { computeWinResult } from './scorer';
import { getTenpaiWaits } from './handAnalyzer';

// Discuss a possible route separately from a yaku the player already has.
// A pair of value tiles gives fu, but does not score the triplet's han.
export function explainRoutes(view: AIView, hand: Tile[], discard: Tile) {
  const { self, round, seen } = view;
  const closed = self.melds.every((m) => m.type === 'ankan');
  const all = [...hand, ...self.melds.flatMap((m) => m.tiles)];
  const codes = all.map((t) => t.code);
  const seat = windToCode(self.wind);
  const field = windToCode(round);
  const routes: string[] = [];
  for (const code of new Set([seat, field, 51, 52, 53])) {
    const count = codes.filter((c) => c === code).length;
    const dropped = discard.code === code;
    const double = code === seat && code === field;
    if (!count && !dropped) continue;
    const name = getTileShort(code);
    const role = double
      ? '连风' + name + '（自风＋场风）'
      : code === seat
        ? '自风' + name
        : code === field
          ? '场风' + name
          : name;
    const han = double ? 2 : 1;
    const left = Math.max(0, 4 - seen[code]);
    const kan = self.melds.some((m) => m.tiles.length === 4 && m.tiles[0].code === code);
    if (count >= 3) routes.push(role + (kan ? '已成杠' : '可作刻子') + '，' + han + '番');
    else if (dropped || count === 2 || double) {
      const status = dropped
        ? count === 0
          ? '舍去最后一张'
          : count === 1
            ? '拆对'
            : '拆刻'
        : count === 2
          ? '保留对子'
          : '保留单张';
      const need = 3 - count;
      const potential =
        left >= need ? `再得${need}张可成刻，${han}番` : `最多余${left}张，无法再成刻（原可得${han}番）`;
      routes.push(`${role}${status}，${potential}`);
    }
  }
  if (codes.every(isSimple)) routes.push('可争取断幺九 1番');
  const suits = new Set(codes.filter((c) => c < 40).map((c) => Math.floor(c / 10)));
  if (suits.size === 1) {
    const honors = codes.some((c) => c >= 40);
    routes.push('可争取' + (honors ? '混一色' : '清一色') + ' ' + ((honors ? 2 : 5) + Number(closed)) + '番');
  }
  const pairs = [...new Set(codes)].filter((c) => codes.filter((x) => x === c).length >= 2).length;
  if (!self.melds.length && pairs >= 5) routes.push(`已留${pairs}对，可争取七对子 2番`);
  if (!routes.length) routes.push(closed ? '保留门清，可争取立直或门清自摸' : '尚无明确役种，副露后不能立直');
  return routes;
}

// Use the same legal decompositions and scoring as settlement. No unknown red
// five, ura, first-turn, last-tile or other situational bonus is assumed.
export function ronPreview(view: AIView, hand: Tile[], discard: Tile, draws: number[], indicators: Tile[]) {
  const player = view.self;
  const hand13 = hand.map((t) => t.code);
  const melds = player.melds;
  const river = [...player.discards, discard].map((t) => t.code);
  if (getTenpaiWaits(hand13, melds).some((c) => river.includes(c))) return '舍牌振听，只能自摸';
  if (!draws.length) return '所有听张均已见';
  const held = [...hand, ...melds.flatMap((m) => m.tiles)];
  const roundWind = view.round;
  const dealerIndex = player.wind === 'east' ? player.id : view.foes.find((p) => p.wind === 'east')!.id;
  const lines: string[] = [];
  for (const winTile of draws) {
    const options = getYakuOptions({
      hand13,
      winTile,
      player,
      melds,
      roundWind,
      winType: 'ron',
      isFirstDraw: false,
      isChankan: false,
      isHaitei: false,
      isRinshan: false,
      turnCount: 0,
    });
    let best = 0,
      label = '无役';
    for (const option of options) {
      const score = computeWinResult({
        hand13,
        winTile,
        player,
        melds,
        roundWind,
        winType: 'ron',
        dealerIndex,
        loserIndex: (player.id + 1) % 4,
        honba: 0,
        riichiSticks: 0,
        doraIndicators: indicators,
        uraDoraIndicators: [],
        allTiles: [...held.map((t) => t.code), winTile],
        akaDora: held.filter((t) => t.isAka).length,
        ...option,
      });
      if (score.scoreInfo.ron > best) {
        best = score.scoreInfo.ron;
        label = option.yakuList.map((y) => y.displayName).join('、') + ' ' + best.toLocaleString() + ' 点';
      }
    }
    lines.push(getTileShort(winTile) + '：' + label);
  }
  return lines.join('；');
}
