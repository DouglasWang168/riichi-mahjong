// ============================================================
// 手牌分析：向听数、和牌判断、等待牌、手牌分解
// ============================================================
import type { TileCode, Meld, MentsuBlock, WaitType } from '../types/mahjong';
import { codeToIdx, idxToCode, KOKUSHI_TILES, isNumericSuit, getSuit, getNumber } from './tiles';

// ─── 向听数计算 ───────────────────────────────────────────────

function buildCounts(codes: TileCode[]): number[] {
  const counts = new Array(34).fill(0);
  for (const c of codes) counts[codeToIdx(c)]++;
  return counts;
}

/** 普通手型向听数（DFS递归） */
function shantenNormal(counts: number[], maxMentsu: number): number {
  let best = maxMentsu * 2;

  function dfs(pos: number, mentsu: number, taatsu: number, jantai: boolean): void {
    // Later triplets/sequences can displace a previously selected incomplete group.
    const usable = Math.min(taatsu, maxMentsu - mentsu);
    const s = maxMentsu * 2 - 2 * mentsu - usable - (jantai ? 1 : 0);
    if (s < best) best = s;
    if (s < 0) return;

    // 找下一个非零位置
    let i = pos;
    while (i < 34 && counts[i] === 0) i++;
    if (i >= 34) return;

    // 尝试雀头（对子）
    if (!jantai && counts[i] >= 2) {
      counts[i] -= 2;
      dfs(i, mentsu, taatsu, true);
      counts[i] += 2;
    }

    // 尝试刻子
    if (counts[i] >= 3) {
      counts[i] -= 3;
      dfs(i, mentsu + 1, taatsu, jantai);
      counts[i] += 3;
    }

    // 尝试顺子（数牌）
    if (i < 27) {
      const suit = Math.floor(i / 9), num = i % 9;
      if (num <= 6) {
        const a = i + 1, b = i + 2;
        if (Math.floor(a / 9) === suit && Math.floor(b / 9) === suit
          && counts[a] > 0 && counts[b] > 0) {
          counts[i]--; counts[a]--; counts[b]--;
          dfs(i, mentsu + 1, taatsu, jantai);
          counts[i]++; counts[a]++; counts[b]++;
        }
      }
    }

    // 尝试对子搭子（刻子的搭子）
    if (mentsu + taatsu < maxMentsu && counts[i] >= 2) {
      counts[i] -= 2;
      dfs(i + 1, mentsu, taatsu + 1, jantai);
      counts[i] += 2;
    }

    // 尝试顺子搭子
    if (mentsu + taatsu < maxMentsu && i < 27 && counts[i] >= 1) {
      const suit = Math.floor(i / 9), num = i % 9;
      // 两面/边张
      if (num <= 7) {
        const a = i + 1;
        if (Math.floor(a / 9) === suit && counts[a] > 0) {
          counts[i]--; counts[a]--;
          dfs(i, mentsu, taatsu + 1, jantai);
          counts[i]++; counts[a]++;
        }
      }
      // 坎张
      if (num <= 6) {
        const b = i + 2;
        if (Math.floor(b / 9) === suit && counts[b] > 0) {
          counts[i]--; counts[b]--;
          dfs(i, mentsu, taatsu + 1, jantai);
          counts[i]++; counts[b]++;
        }
      }
    }

    // 跳过当前位置（废牌）
    const saved = counts[i];
    counts[i] = 0;
    dfs(i + 1, mentsu, taatsu, jantai);
    counts[i] = saved;
  }

  dfs(0, 0, 0, false);
  return best;
}

/** 七对子向听数 */
function shantenChiitoitsu(counts: number[]): number {
  const pairs = counts.filter(n => n >= 2).length;
  const distinct = counts.filter(n => n > 0).length;
  return 6 - pairs + Math.max(0, 7 - distinct);
}

/** 国士无双向听数 */
function shantenKokushi(counts: number[]): number {
  const kokushiIdx = KOKUSHI_TILES.map(codeToIdx);
  let uniqueCount = 0;
  let hasPair = false;
  for (const idx of kokushiIdx) {
    if (counts[idx] > 0) {
      uniqueCount++;
      if (counts[idx] >= 2) hasPair = true;
    }
  }
  return 13 - uniqueCount - (hasPair ? 1 : 0);
}

/**
 * 计算向听数
 * @param handCodes 手牌牌码数组（13张或14张）
 * @param groups 已副露的面子，或仅做牌形分析时的面子数
 */
export function calculateShanten(handCodes: TileCode[], groups: number | Meld[] = 0): number {
  const meldCount = typeof groups === 'number' ? groups : groups.length;
  const counts = buildCounts(handCodes);
  const maxMentsu = 4 - meldCount;

  let best = shantenNormal(counts, maxMentsu);

  // 只有无副露才检查七对子和国士
  if (meldCount === 0) {
    best = Math.min(best, shantenChiitoitsu(counts));
    best = Math.min(best, shantenKokushi(counts));
  }

  // 自己的面子也占用牌张。别家的明牌不影响形式听牌。
  if (best === 0 && handCodes.length === 13 - meldCount * 3 &&
      (counts.includes(4) || (typeof groups !== 'number' && groups.length)) &&
      !findWaits(handCodes, groups).length) return 1;
  return best;
}

/** 检查14张牌是否和牌（向听数=-1） */
export function isWinningHand(hand13: TileCode[], winTile: TileCode, groups: number | Meld[] = 0): boolean {
  const meldCount = typeof groups === 'number' ? groups : groups.length;
  if (hand13.length !== 13 - meldCount * 3) return false;
  const hand = [...hand13, winTile];
  const counts = buildCounts(hand);
  if (typeof groups !== 'number') {
    const owned = [...counts];
    for (const m of groups) {
      for (const tile of m.tiles) if (++owned[codeToIdx(tile.code)] > 4) return false;
    }
  }
  if (counts.some(n => n > 4)) return false;
  if (!meldCount && (isChiitoitsu(hand) || isKokushi(hand))) return true;

  // Prove the shape independently of the shanten estimate.
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] < 2) continue;
    counts[i] -= 2;
    if (extractMentsu(counts, [])) return true;
    counts[i] += 2;
  }
  return false;
}

/** 获取听牌等待列表（13张手牌 + melds） */
export function getTenpaiWaits(hand13: TileCode[], groups: number | Meld[] = 0): TileCode[] {
  const count = typeof groups === 'number' ? groups : groups.length;
  if (hand13.length !== 13 - count * 3 || calculateShanten(hand13, count) !== 0) return [];
  return findWaits(hand13, groups);
}

function findWaits(hand13: TileCode[], groups: number | Meld[]): TileCode[] {

  const waits: TileCode[] = [];
  // 遍历所有34种牌
  for (let idx = 0; idx < 34; idx++) {
    const code = idxToCode(idx);
    if (isWinningHand(hand13, code, groups)) {
      waits.push(code);
    }
  }
  return waits;
}

// ─── 手牌完整分解（用于役判断） ──────────────────────────────

export interface DecompState {
  waitType?: WaitType;
  jantai: TileCode;
  mentsu: MentsuBlock[];
}

function extractMentsu(counts: number[], result: MentsuBlock[], collect?: (blocks: MentsuBlock[]) => void): boolean {
  let i = 0;
  while (i < 34 && counts[i] === 0) i++;
  if (i === 34) {
    if (collect) collect(result);
    return !collect; // 只检查能否和牌时，找到一种拆法即可停止
  }

  // 尝试刻子
  if (counts[i] >= 3) {
    counts[i] -= 3;
    const tile = idxToCode(i);
    result.push({ type: 'koutsu', codes: [tile, tile, tile], isOpen: false });
    if (extractMentsu(counts, result, collect)) {
      counts[i] += 3;
      return true;
    }
    result.pop();
    counts[i] += 3;
  }

  // 尝试顺子（仅数牌）
  if (i < 27) {
    const suit = Math.floor(i / 9), num = i % 9;
    if (num <= 6) {
      const a = i + 1, b = i + 2;
      if (Math.floor(a / 9) === suit && Math.floor(b / 9) === suit
        && counts[a] > 0 && counts[b] > 0) {
        counts[i]--; counts[a]--; counts[b]--;
        result.push({
          type: 'shuntsu',
          codes: [idxToCode(i), idxToCode(a), idxToCode(b)],
          isOpen: false
        });
        if (extractMentsu(counts, result, collect)) {
          counts[i]++; counts[a]++; counts[b]++;
          return true;
        }
        result.pop();
        counts[i]++; counts[a]++; counts[b]++;
      }
    }
  }

  return false;
}

/**
 * 获取14张手牌的所有合法分解（普通手型）
 * 返回 [雀头牌码, 面子列表] 的所有可能组合
 */
export function getAllDecompositions(
  hand14Codes: TileCode[],
  openMelds: Meld[]
): DecompState[] {
  const counts = buildCounts(hand14Codes);
  const results: DecompState[] = [];
  const openBlocks: MentsuBlock[] = openMelds.map(m => ({
    type: m.type === 'chi' ? 'shuntsu' : m.type === 'pon' ? 'koutsu' : 'kantsu',
    codes: m.tiles.map(t => t.code).sort((a, b) => a - b),
    isOpen: m.type !== 'ankan',
  }));
  for (let j = 0; j < 34; j++) {
    if (counts[j] < 2) continue;
    counts[j] -= 2;
    extractMentsu(counts, [], blocks => {
      results.push({ jantai: idxToCode(j), mentsu: [...blocks, ...openBlocks] });
    });
    counts[j] += 2;
  }
  return results;
}

/** 对同一拆法，分别考虑和牌落在雀头或各个暗面子中的情况。 */
export function getWinningDecompositions(
  hand: TileCode[], melds: Meld[], winTile: TileCode, winType: 'ron' | 'tsumo'
): DecompState[] {
  const results: DecompState[] = [];
  for (const d of getAllDecompositions(hand, melds)) {
    if (d.jantai === winTile) results.push({ ...d, waitType: 'tanki' });
    for (const [index, block] of d.mentsu.entries()) {
      if (block.isOpen || block.type === 'kantsu' || !block.codes.includes(winTile)) continue;
      const waitType = getWaitType({ jantai: d.jantai, mentsu: [block] }, winTile);
      const mentsu = [...d.mentsu];
      // 荣和补成的刻子按明刻计符，不破坏门清。
      if (winType === 'ron' && block.type === 'koutsu') mentsu[index] = { ...block, isOpen: true };
      results.push({ ...d, mentsu, waitType });
    }
  }
  return results;
}

// ─── 等待类型判断 ────────────────────────────────────────────

/**
 * 判断和牌的等待类型
 */
export function getWaitType(decomp: DecompState, winTile: TileCode): WaitType {
  if (decomp.waitType) return decomp.waitType;
  // 检查是否为单骑（雀头）
  if (decomp.jantai === winTile) {
    // 如果是单骑，需要确认不是其他等待
    // 如果和牌牌在某个面子里，则不是单骑
    const inMentsu = decomp.mentsu.some(m => !m.isOpen && m.codes.includes(winTile));
    if (!inMentsu) return 'tanki';
  }

  // 找到包含和牌的面子
  for (const m of decomp.mentsu) {
    if (m.isOpen || !m.codes.includes(winTile)) continue;

    if (m.type === 'koutsu') {
      // 刻子中的和牌：双碰（shanpon）或者单骑
      // 双碰：雀头是另一对，和牌完成某对变刻子
      // 简化判断：如果雀头牌码不等于和牌，且面子类型为刻子
      return 'shanpon';
    }

    if (m.type === 'shuntsu') {
      const sorted = [...m.codes].sort((a, b) => a - b);
      const pos = sorted.indexOf(winTile);
      const nums = sorted.map(getNumber);

      // 坎张：中间的牌
      if (pos === 1) return 'kanchan';

      // 边张：1-2-3等待3，7-8-9等待7
      if (pos === 0) {
        // 和牌是最小的，等待类型取决于另一端
        if (nums[2] === 9) return 'penchan'; // _-8-9等待7
        return 'ryanmen';
      }
      if (pos === 2) {
        // 和牌是最大的
        if (nums[0] === 1) return 'penchan'; // 1-2-_等待3
        return 'ryanmen';
      }
    }
  }

  return 'tanki'; // 默认
}

// ─── 七对子和国士检查 ────────────────────────────────────────

export function isChiitoitsu(hand14Codes: TileCode[]): boolean {
  const counts = buildCounts(hand14Codes);
  let pairCount = 0;
  for (let i = 0; i < 34; i++) {
    if (counts[i] === 2) pairCount++;
    else if (counts[i] !== 0) return false; // 有非对子
  }
  return pairCount === 7;
}

export function isKokushi(hand14Codes: TileCode[]): boolean {
  const counts = buildCounts(hand14Codes);
  const kokushiIdx = KOKUSHI_TILES.map(codeToIdx);
  let uniqueCount = 0, hasPair = false;
  for (const idx of kokushiIdx) {
    if (counts[idx] > 0) uniqueCount++;
    if (counts[idx] >= 2) hasPair = true;
  }
  // 其他牌必须为0
  const totalKokushi = kokushiIdx.reduce((s, i) => s + counts[i], 0);
  const total = counts.reduce((a, b) => a + b, 0);
  if (total !== totalKokushi) return false;
  return uniqueCount === 13 && hasPair;
}

/** 国士十三面（所有13种幺九各有1张，且摸的那张也是幺九） */
export function isKokushiThirteenWait(hand13Codes: TileCode[], winTile: TileCode): boolean {
  const counts = buildCounts(hand13Codes);
  const kokushiIdx = KOKUSHI_TILES.map(codeToIdx);
  // 13张手牌必须是13种幺九各一张
  for (const idx of kokushiIdx) {
    if (counts[idx] !== 1) return false;
  }
  // 检查是否所有牌都是幺九
  const total = counts.reduce((a, b) => a + b, 0);
  if (total !== 13) return false;
  // 摸的牌是幺九
  return KOKUSHI_TILES.includes(winTile);
}

// ─── 可吃的组合 ─────────────────────────────────────────────

/**
 * 获取能吃特定牌的组合（返回手牌中两张牌码）
 */
export function getChiCombinations(handCodes: TileCode[], discardCode: TileCode): TileCode[][] {
  if (!isNumericSuit(discardCode)) return [];

  const result: TileCode[][] = [];
  const suit = getSuit(discardCode);
  const num = getNumber(discardCode);

  // 可能的顺子组合：和discardCode配合的两张牌
  const combos: [number, number][] = [];
  if (num >= 3) combos.push([num - 2, num - 1]); // discard是最大
  if (num >= 2 && num <= 8) combos.push([num - 1, num + 1]); // discard是中间（坎张）
  if (num <= 7) combos.push([num + 1, num + 2]); // discard是最小

  for (const [n1, n2] of combos) {
    const c1 = (suit === 'man' ? 10 : suit === 'pin' ? 20 : 30) + n1;
    const c2 = (suit === 'man' ? 10 : suit === 'pin' ? 20 : 30) + n2;

    // 检查手牌中是否有这两张
    const tempHand = [...handCodes];
    const i1 = tempHand.indexOf(c1);
    if (i1 < 0) continue;
    tempHand.splice(i1, 1);
    const i2 = tempHand.indexOf(c2);
    if (i2 < 0) continue;

    result.push([c1, c2]);
  }

  return result;
}

/** 检查手牌是否能碰特定牌 */
export function canPon(handCodes: TileCode[], discardCode: TileCode): boolean {
  return handCodes.filter(c => c === discardCode).length >= 2;
}

/** 检查手牌是否能明杠特定牌 */
export function canMinkan(handCodes: TileCode[], discardCode: TileCode): boolean {
  return handCodes.filter(c => c === discardCode).length >= 3;
}

/** 获取可暗杠的牌（手牌中有4张的） */
export function getAnkanOptions(handCodes: TileCode[]): TileCode[] {
  const counts: Record<number, number> = {};
  for (const c of handCodes) counts[c] = (counts[c] ?? 0) + 1;
  return Object.entries(counts)
    .filter(([, cnt]) => cnt >= 4)
    .map(([code]) => Number(code));
}

/** 获取可加杠的牌（已有碰的牌码） */
export function getKakanOptions(handCodes: TileCode[], melds: Meld[]): TileCode[] {
  const ponCodes = melds.filter(m => m.type === 'pon').map(m => m.tiles[0].code);
  return ponCodes.filter(c => handCodes.includes(c));
}
