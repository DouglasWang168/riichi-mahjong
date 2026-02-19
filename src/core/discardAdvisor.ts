// ============================================================
// 打牌建议：根据桌面明牌统计，推荐最优弃牌
// ============================================================
import type { TileCode, Meld, GameState } from '../types/mahjong';
import { codeToIdx, idxToCode } from './tiles';
import { calculateShanten, getTenpaiWaits } from './handAnalyzer';

export interface DiscardAdvice {
  bestCode: TileCode;
  shanten: number;      // 弃牌后的向听数（0=听牌，-1=和牌）
  usefulLeft: number;   // 剩余有效牌张数
}

/**
 * 收集桌面所有明牌（各家河牌 + 所有副露牌），用于统计剩余有效牌。
 * 不包含本家手牌（手牌在 getBestDiscard 内部单独处理）。
 */
export function collectSeenCodes(state: GameState): TileCode[] {
  const seen: TileCode[] = [];
  for (const p of state.players) {
    for (const d of p.discards) seen.push(d.code);
    for (const m of p.melds) {
      for (const t of m.tiles) seen.push(t.code);
    }
  }
  return seen;
}

/**
 * 给定当前手牌（含摸牌，共13或14张），返回最优弃牌建议。
 * @param handCodes  当前所有手牌（包含摸到的牌）
 * @param melds      本家已有的副露
 * @param seenCodes  桌面明牌（collectSeenCodes 的结果，不含本家手牌）
 */
export function getBestDiscard(
  handCodes: TileCode[],
  melds: Meld[],
  seenCodes: TileCode[],
): DiscardAdvice | null {
  if (handCodes.length === 0) return null;

  const meldCount = melds.length;

  // 基础剩余张数（只扣除桌面明牌）
  const baseRem = new Array(34).fill(4);
  for (const c of seenCodes) {
    const i = codeToIdx(c);
    if (i >= 0) baseRem[i] = Math.max(0, baseRem[i] - 1);
  }

  let bestCode: TileCode = handCodes[0];
  let bestScore = -Infinity;
  let bestShanten = 8;
  let bestUseful = 0;

  const tried = new Set<TileCode>();

  for (const code of handCodes) {
    if (tried.has(code)) continue;
    tried.add(code);

    // 弃掉第一张该code，得到13张（或更少）手牌
    const idx = handCodes.indexOf(code);
    const hand13 = [...handCodes.slice(0, idx), ...handCodes.slice(idx + 1)];
    const shanten = calculateShanten(hand13, meldCount);

    // 在基础剩余中再扣除手牌（得到"真正在牌山里的剩余"）
    const rem = [...baseRem];
    for (const c of hand13) {
      const i = codeToIdx(c);
      if (i >= 0) rem[i] = Math.max(0, rem[i] - 1);
    }

    let useful = 0;
    if (shanten <= 0) {
      // 听牌或已和：统计等待牌的剩余张数
      const waits = getTenpaiWaits(hand13, meldCount);
      for (const w of waits) {
        useful += rem[codeToIdx(w)] ?? 0;
      }
    } else {
      // 未听牌：统计能降低向听数的有效牌张数
      for (let i = 0; i < 34; i++) {
        if (rem[i] === 0) continue;
        const addCode = idxToCode(i);
        const test = [...hand13, addCode];
        if (calculateShanten(test, meldCount) < shanten) {
          useful += rem[i];
        }
      }
    }

    // 向听数更低 >> 有效牌更多
    const score = -shanten * 10000 + useful;
    if (score > bestScore) {
      bestScore = score;
      bestCode = code;
      bestShanten = shanten;
      bestUseful = useful;
    }
  }

  return { bestCode, shanten: bestShanten, usefulLeft: bestUseful };
}
