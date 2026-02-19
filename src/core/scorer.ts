// ============================================================
// 符数计算 & 点数计算
// ============================================================
import type { TileCode, Meld, PlayerState, YakuResult, WinType, Wind, MentsuBlock } from '../types/mahjong';
import {
  isTerminalOrHonor, isDragon, isWind, windToCode, getDoraFromIndicator
} from './tiles';
import { getAllDecompositions, getWaitType, isChiitoitsu } from './handAnalyzer';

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
  yakuList: YakuResult[]
): FuResult {
  const hand14 = [...hand13, winTile];

  // 七对子固定25符
  if (isChiitoitsu(hand14)) {
    return { fu: 25, detail: ['七对子固定25符'] };
  }

  // 平和+自摸=20符
  const hasPinfu = yakuList.some(y => y.name === 'pinfu');
  if (hasPinfu && winType === 'tsumo') {
    return { fu: 20, detail: ['平和自摸20符'] };
  }

  const decomps = getAllDecompositions(hand14, melds);
  if (decomps.length === 0) return { fu: 30, detail: ['基本符30'] };

  // 选择符数最高的分解（实际应选最高番的，但通常一致）
  let best = 0;
  let bestDetail: string[] = [];

  for (const decomp of decomps) {
    const detail: string[] = [];
    let fu = 0;

    // 基本符
    const isOpen = melds.length > 0;
    if (!isOpen) {
      // 门清荣和+10（平和除外由上面处理）
      fu += 30;
      detail.push('基本符30');
      if (winType === 'ron') {
        fu += 10;
        detail.push('门清荣和+10');
      }
    } else {
      fu += 20;
      detail.push('副露基本符20');
    }

    // 摸和+2
    if (winType === 'tsumo') {
      fu += 2;
      detail.push('自摸+2');
    }

    // 雀头符
    const jantai = decomp.jantai;
    if (isDragon(jantai)) { fu += 2; detail.push(`${jantai}对子+2`); }
    if (isWind(jantai)) {
      if (jantai === windToCode(player.wind)) { fu += 2; detail.push('自风对子+2'); }
      if (jantai === windToCode(roundWind)) { fu += 2; detail.push('场风对子+2'); }
    }

    // 待牌符
    const waitType = getWaitType(decomp, winTile);
    if (waitType === 'tanki' || waitType === 'kanchan' || waitType === 'penchan') {
      fu += 2;
      detail.push(`${waitType}+2`);
    }

    // 面子符
    for (const m of decomp.mentsu) {
      const mFu = getMentsuFu(m);
      if (mFu > 0) {
        fu += mFu;
        detail.push(`${m.type}+${mFu}`);
      }
    }

    // 取整到10的倍数（向上取整）
    fu = Math.ceil(fu / 10) * 10;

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
  baseScore: number;
  han: number;
  fu: number;
  isMangan: boolean;
  scoreLabel: string;
  dealerWin: number;   // 庄家荣和或庄家自摸总收入
  nonDealerRon: number; // 非庄家荣和总收入
  nonDealerTsumoDealer: number;  // 非庄家自摸时庄家支付
  nonDealerTsumoNonDealer: number; // 非庄家自摸时子家各支付
}

function roundUp100(n: number): number {
  return Math.ceil(n / 100) * 100;
}

export function calculateScore(han: number, fu: number, _isDealer: boolean): ScoreInfo {
  // 役满检查
  if (han >= 13) {
    const multiplier = han >= 26 ? 2 : 1;
    const base = 8000 * multiplier;
    return {
      baseScore: base,
      han, fu,
      isMangan: true,
      scoreLabel: multiplier === 2 ? '双役满' : '役满',
      dealerWin: base * 6,
      nonDealerRon: base * 4,
      nonDealerTsumoDealer: base * 2,
      nonDealerTsumoNonDealer: base,
    };
  }

  // 基本点数
  const basicPoints = fu * Math.pow(2, han + 2);

  // 判断是否满贯
  let isMangan = false;
  let scoreLabel = '';

  if (han >= 11) {
    isMangan = true;
    scoreLabel = '三倍满';
    const base = 24000;
    return {
      baseScore: 8000, han, fu, isMangan,
      scoreLabel,
      dealerWin: base,
      nonDealerRon: base * 2 / 3,
      nonDealerTsumoDealer: base / 2,
      nonDealerTsumoNonDealer: base / 4,
    };
  }

  if (han >= 8) {
    isMangan = true;
    scoreLabel = '倍满';
    const base = 16000;
    return {
      baseScore: 8000, han, fu, isMangan,
      scoreLabel,
      dealerWin: base,
      nonDealerRon: base * 2 / 3,
      nonDealerTsumoDealer: base / 2,
      nonDealerTsumoNonDealer: base / 4,
    };
  }

  if (han >= 6) {
    isMangan = true;
    scoreLabel = '跳满';
    const base = 12000;
    return {
      baseScore: 8000, han, fu, isMangan,
      scoreLabel,
      dealerWin: base,
      nonDealerRon: base * 2 / 3,
      nonDealerTsumoDealer: base / 2,
      nonDealerTsumoNonDealer: base / 4,
    };
  }

  if (han >= 5 || basicPoints >= 2000) {
    isMangan = true;
    scoreLabel = '满贯';
    return {
      baseScore: 2000, han, fu, isMangan,
      scoreLabel,
      dealerWin: 12000,
      nonDealerRon: 8000,
      nonDealerTsumoDealer: 4000,
      nonDealerTsumoNonDealer: 2000,
    };
  }

  // 普通点数
  const dealerWin = roundUp100(basicPoints * 6);
  const nonDealerRon = roundUp100(basicPoints * 4);
  const nonDealerTsumoDealer = roundUp100(basicPoints * 2);
  const nonDealerTsumoNonDealer = roundUp100(basicPoints);

  return {
    baseScore: basicPoints,
    han, fu, isMangan: false,
    scoreLabel: `${han}番${fu}符`,
    dealerWin,
    nonDealerRon,
    nonDealerTsumoDealer,
    nonDealerTsumoNonDealer,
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
  riichiSticks: number
): number[] {
  const payments = [0, 0, 0, 0]; // 各玩家点数变化

  const honbaBonus = honba * 300;

  if (winType === 'ron') {
    const loserIdx = loser!;
    const base = isDealer ? scoreInfo.dealerWin : scoreInfo.nonDealerRon;
    const total = base + honbaBonus;
    payments[loserIdx] = -total;
    payments[winner] = total + riichiSticks * 1000;
  } else {
    // 自摸
    if (isDealer) {
      // 庄家自摸：三家各付 dealerWin/3 （已经是每人份了）
      const each = scoreInfo.dealerWin / 3;
      for (let i = 0; i < 4; i++) {
        if (i === winner) continue;
        const pay = roundUp100(each) + Math.round(honbaBonus / 3);
        payments[i] = -pay;
        payments[winner] += pay;
      }
    } else {
      // 子家自摸：庄家付 nonDealerTsumoDealer，其他子家各付 nonDealerTsumoNonDealer
      for (let i = 0; i < 4; i++) {
        if (i === winner) continue;
        const isOtherDealer = i === getDealerIndex(); // 需要外部传入
        const base = isOtherDealer
          ? scoreInfo.nonDealerTsumoDealer
          : scoreInfo.nonDealerTsumoNonDealer;
        const pay = base + Math.round(honbaBonus / 3);
        payments[i] = -pay;
        payments[winner] += pay;
      }
      payments[winner] += riichiSticks * 1000;
    }
  }

  return payments;
}

// 临时函数，实际使用时通过参数传入庄家index
let _dealerIndex = 0;
function getDealerIndex() { return _dealerIndex; }
export function setDealerIndex(idx: number) { _dealerIndex = idx; }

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
  allTiles: TileCode[]; // 手牌+摸牌用于宝牌计算
}): { han: number; fu: number; payments: number[]; scoreInfo: ScoreInfo; doraCount: number; uraDoraCount: number } {
  const { hand13, winTile, melds, player, roundWind, winType, loserIndex,
    dealerIndex, honba, riichiSticks, doraIndicators, uraDoraIndicators,
    yakuList, allTiles } = params;

  const isDealer = player.id === dealerIndex;

  // 计算符数
  const fuResult = calculateFu(hand13, winTile, melds, player, roundWind, winType, yakuList);
  const fu = fuResult.fu;

  // 统计番数
  let han = 0;
  const hasYakuman = yakuList.some(y => y.isYakuman);
  if (hasYakuman) {
    han = yakuList.reduce((s, y) => s + (y.isYakuman ? 13 * y.yakumanMultiplier : 0), 0);
  } else {
    han = yakuList.reduce((s, y) => s + y.han, 0);
  }

  // 宝牌计算（役满时也计入）
  const doraCodes = doraIndicators.map(d => getDoraFromIndicator(d.code));
  const uraDoraCodes = uraDoraIndicators.map(d => getDoraFromIndicator(d.code));

  const doraCount = allTiles.filter(c => doraCodes.includes(c)).length
    + 0; // 赤宝牌通过Tile.isAka从外部传入

  const uraDoraCount = player.isRiichi
    ? allTiles.filter(c => uraDoraCodes.includes(c)).length
    : 0;

  const totalHan = han + doraCount + uraDoraCount;

  setDealerIndex(dealerIndex);
  const scoreInfo = calculateScore(totalHan, fu, isDealer);
  const payments = calculatePayments(
    scoreInfo, winType, player.id, loserIndex, isDealer, honba, riichiSticks
  );

  return { han: totalHan, fu, payments, scoreInfo, doraCount, uraDoraCount };
}
