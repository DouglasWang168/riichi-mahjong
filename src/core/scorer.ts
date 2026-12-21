// ============================================================
// 符数计算 & 点数计算
// ============================================================
import type { TileCode, Meld, PlayerState, YakuResult, WinType, Wind, MentsuBlock } from '../types/mahjong';
import {
  isTerminalOrHonor, isDragon, isWind, windToCode, countDoraCodes, getTileShort
} from './tiles';
import { getWinningDecompositions, getWaitType, type DecompState } from './handAnalyzer';

// ─── 符数计算 ─────────────────────────────────────────────────

interface FuResult {
  fu: number;
  detail: string[];
}

export function calculateFu(
  hand13: TileCode[],
  winTile: TileCode,
  melds: Meld[],
  player: PlayerState,
  roundWind: Wind,
  winType: WinType,
  yakuList: YakuResult[],
  selected?: DecompState
): FuResult {
  const hand14 = [...hand13, winTile];

  // 七对子固定 25 符
  if (yakuList.some(y => y.name === 'chiitoitsu')) {
    return { fu: 25, detail: ['七对子固定 25 符'] };
  }

  // 平和+自摸=20符
  const hasPinfu = yakuList.some(y => y.name === 'pinfu');
  if (hasPinfu && winType === 'tsumo') {
    return { fu: 20, detail: ['平和自摸固定 20 符'] };
  }

  const decomps = selected ? [selected] : getWinningDecompositions(hand14, melds, winTile, winType);
  if (decomps.length === 0) return { fu: 30, detail: ['基本符30'] };

  let best = 0;
  let bestDetail: string[] = [];

  for (const decomp of decomps) {
    const detail = ['底符 20'];
    let fu = 20;
    if (winType === 'ron' && melds.every(m => m.type === 'ankan')) {
      fu += 10;
      detail.push('门清荣和 +10');
    }

    // 摸和+2
    if (winType === 'tsumo') {
      fu += 2;
      detail.push('自摸 +2');
    }

    // 雀头符
    const jantai = decomp.jantai;
    if (isDragon(jantai)) { fu += 2; detail.push(`${getTileShort(jantai)}雀头 +2`); }
    if (isWind(jantai)) {
      if (jantai === windToCode(player.wind)) { fu += 2; detail.push(`自风${getTileShort(jantai)}雀头 +2`); }
      if (jantai === windToCode(roundWind)) { fu += 2; detail.push(`场风${getTileShort(jantai)}雀头 +2`); }
    }

    // 待牌符
    const waitType = getWaitType(decomp, winTile);
    if (waitType === 'tanki' || waitType === 'kanchan' || waitType === 'penchan') {
      fu += 2;
      const label = { tanki: '单骑', kanchan: '嵌张', penchan: '边张' }[waitType];
      detail.push(`${label}等${getTileShort(winTile)} +2`);
    }

    // 面子符
    for (const m of decomp.mentsu) {
      const mFu = getMentsuFu(m);
      if (mFu > 0) {
        fu += mFu;
        const kind = m.type === 'kantsu' ? '杠' : '刻';
        detail.push(`${getTileShort(m.codes[0])}${m.isOpen ? '明' : '暗'}${kind} +${mFu}`);
      }
    }

    // 取整到10的倍数（向上取整）
    const raw = fu;
    fu = Math.max(30, Math.ceil(raw / 10) * 10);
    if (raw === 20) detail.push('副露荣和最低 30 符');
    else if (raw !== fu) detail.push(`${raw} 符进位至 ${fu} 符`);

    if (fu > best) {
      best = fu;
      bestDetail = detail;
    }
  }

  return { fu: best || 30, detail: bestDetail };
}

function getMentsuFu(m: MentsuBlock): number {
  const isYaochuuha = isTerminalOrHonor(m.codes[0]);

  if (m.type === 'shuntsu') return 0;

  if (m.type === 'koutsu') {
    if (m.isOpen) return isYaochuuha ? 4 : 2;
    return isYaochuuha ? 8 : 4;
  }

  if (m.type === 'kantsu') {
    if (m.isOpen) return isYaochuuha ? 16 : 8;
    return isYaochuuha ? 32 : 16;
  }

  return 0;
}

// ─── 点数计算 ─────────────────────────────────────────────────

export interface ScoreInfo {
  ron: number;
  baseScore: number;
  han: number;
  fu: number;
  isMangan: boolean;
  scoreLabel: string;
  dealerWin: number;   // 庄家荣和收入
  nonDealerRon: number; // 非庄家荣和总收入
  nonDealerTsumoDealer: number;  // 非庄家自摸时庄家支付
  nonDealerTsumoNonDealer: number; // 非庄家自摸时子家各支付
}

function roundUp100(n: number): number {
  return Math.ceil(n / 100) * 100;
}

export function calculateScore(han: number, fu: number, isDealer: boolean, yakuman = 0): ScoreInfo {
  // 普通累计番数封顶为一倍役满。只有实际役满可以复合。
  const basic = fu * 2 ** (han + 2);
  let base = basic;
  let scoreLabel = `${han}番${fu}符`;
  if (yakuman > 0 || han >= 13) {
    base = 8000 * Math.max(1, yakuman);
    scoreLabel = yakuman > 2 ? `${yakuman}倍役满` : yakuman === 2 ? '双役满' : yakuman ? '役满' : '累计役满';
  } else if (han >= 11) {
    base = 6000;
    scoreLabel = '三倍满';
  } else if (han >= 8) {
    base = 4000;
    scoreLabel = '倍满';
  } else if (han >= 6) {
    base = 3000;
    scoreLabel = '跳满';
  } else if (han >= 5 || basic >= 2000) {
    base = 2000;
    scoreLabel = '满贯';
  }
  return {
    baseScore: base, han, fu, isMangan: base >= 2000, scoreLabel,
    dealerWin: roundUp100(base * 6),
    nonDealerRon: roundUp100(base * 4),
    nonDealerTsumoDealer: roundUp100(base * 2),
    nonDealerTsumoNonDealer: roundUp100(base),
    ron: roundUp100(base * (isDealer ? 6 : 4)),
  };
}

// ─── 计算支付（含本场/立直棒） ────────────────────────────────

export function calculatePayments(
  scoreInfo: ScoreInfo,
  winType: WinType,
  winner: number,
  loser: number | undefined,
  isDealer: boolean,
  honba: number,
  riichiSticks: number,
  dealerIndex = 0
): number[] {
  const payments = [0, 0, 0, 0]; // 各玩家点数变化

  if (winType === 'ron') {
    if (loser === undefined) throw new Error('荣和缺少放铳者');
    const total = (isDealer ? scoreInfo.dealerWin : scoreInfo.nonDealerRon) + honba * 300;
    payments[loser] = -total;
    payments[winner] = total;
  } else {
    for (let i = 0; i < 4; i++) {
      if (i === winner) continue;
      const share = isDealer || i === dealerIndex
        ? scoreInfo.nonDealerTsumoDealer : scoreInfo.nonDealerTsumoNonDealer;
      const pay = share + honba * 100;
      payments[i] = -pay;
      payments[winner] += pay;
    }
  }
  payments[winner] += riichiSticks * 1000;
  return payments;
}

/**
 * 完整的和牌结算计算
 */
export function computeWinResult(params: {
  hand13: TileCode[];
  winTile: TileCode;
  melds: Meld[];
  player: PlayerState;
  roundWind: Wind;
  winType: WinType;
  loserIndex?: number;
  dealerIndex: number;
  honba: number;
  riichiSticks: number;
  doraIndicators: { code: TileCode }[];
  uraDoraIndicators: { code: TileCode }[];
  yakuList: YakuResult[];
  allTiles: TileCode[];
  akaDora?: number;
  selected?: DecompState;
}) {
  const { hand13, winTile, melds, player, roundWind, winType, loserIndex,
    dealerIndex, honba, riichiSticks, doraIndicators, uraDoraIndicators,
    yakuList, allTiles } = params;

  const isDealer = player.id === dealerIndex;

  const yakuman = yakuList.reduce((n, y) => n + (y.isYakuman ? y.yakumanMultiplier : 0), 0);
  const { fu, detail: fuDetails } = yakuman ? { fu: 0, detail: [] }
    : calculateFu(hand13, winTile, melds, player, roundWind, winType, yakuList, params.selected);

  const akaDoraCount = yakuman ? 0 : (params.akaDora ?? 0);
  const indicatorDoraCount = yakuman ? 0 : countDoraCodes(allTiles, doraIndicators);
  const doraCount = indicatorDoraCount + akaDoraCount;
  const uraDoraCount = !yakuman && player.isRiichi ? countDoraCodes(allTiles, uraDoraIndicators) : 0;
  const han = yakuman ? 13 * yakuman : yakuList.reduce((n, y) => n + y.han, 0) + doraCount + uraDoraCount;
  const scoreInfo = calculateScore(han, fu, isDealer, yakuman);
  const payments = calculatePayments(
    scoreInfo, winType, player.id, loserIndex, isDealer, honba, riichiSticks, dealerIndex
  );
  return { han, fu, fuDetails, payments, scoreInfo, doraCount, indicatorDoraCount, akaDoraCount, uraDoraCount };
}
