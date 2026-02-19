// ============================================================
// 役种判断（含役满）
// ============================================================
import type {
  TileCode, Meld, PlayerState, YakuResult, YakuName,
  MentsuBlock, Wind
} from '../types/mahjong';
import {
  getSuit, getNumber, isTerminalOrHonor, isSimple, isDragon, isWind,
  isTerminal, isNumericSuit, isGreenTile, windToCode
} from './tiles';
import {
  getAllDecompositions, isChiitoitsu, isKokushi, isKokushiThirteenWait,
  getWaitType
} from './handAnalyzer';

// ─── 辅助函数 ────────────────────────────────────────────────

function hasOnlyOneNumericSuit(allCodes: TileCode[]): { suit: string | null; hasHonor: boolean } {
  const suits = new Set<string>();
  let hasHonor = false;
  for (const c of allCodes) {
    if (!isNumericSuit(c)) { hasHonor = true; }
    else suits.add(getSuit(c));
  }
  const numSuits = [...suits];
  return { suit: numSuits.length === 1 ? numSuits[0] : null, hasHonor };
}

// ─── 役种名称映射 ─────────────────────────────────────────────

const YAKU_NAMES: Record<YakuName, string> = {
  riichi: '立直', ippatsu: '一发', menzenTsumo: '门前清自摸', pinfu: '平和',
  iipeiko: '一盃口', doubleRiichi: '双立直', tanyao: '断幺九',
  yakuhaiHaku: '白', yakuhaiHatsu: '发', yakuhaiChun: '中',
  yakuhaiJikaze: '自风', yakuhaiBakaze: '场风',
  chanta: '混全带幺', ittsu: '一气通贯', sanshokuDoujun: '三色同顺',
  sanshokuDoukou: '三色同刻', sankantsu: '三杠子', toitoi: '对对和',
  sanankou: '三暗刻', shousangen: '小三元', honroutou: '混老头',
  chiitoitsu: '七对子', honitsu: '混一色', junchan: '纯全带幺九',
  ryanpeiko: '二盃口', chinitsu: '清一色',
  haitei: '海底摸月', houtei: '河底捞鱼', rinshan: '岭上开花', chankan: '槍槓',
  nagashiMangan: '流局满贯',
  tenhou: '天和', chiihou: '地和',
  kokushi: '国士无双', kokushiThirteen: '国士无双十三面',
  suuankou: '四暗刻', suuankouTanki: '四暗刻单骑',
  daisangen: '大三元', tsuiisou: '字一色', ryuuiisou: '绿一色',
  chinroutou: '清老头', chuurenpoutou: '九莲宝灯', chuurenNineWait: '纯正九莲宝灯',
  shousuushii: '小四喜', daisuushii: '大四喜', suukantsu: '四杠子',
};

function yaku(name: YakuName, han: number): YakuResult {
  return { name, han, displayName: YAKU_NAMES[name], isYakuman: false, yakumanMultiplier: 1 };
}

function yakuman(name: YakuName, multiplier: number = 1): YakuResult {
  return { name, han: 13, displayName: YAKU_NAMES[name], isYakuman: true, yakumanMultiplier: multiplier };
}

// ─── 役满检查（优先级高，如有役满则忽略普通役） ───────────────

interface WinContext {
  hand13: TileCode[];    // 13张手牌
  winTile: TileCode;     // 和牌
  melds: Meld[];
  player: PlayerState;
  roundWind: Wind;
  winType: 'tsumo' | 'ron';
  isFirstDraw: boolean;  // 第一巡
  isChankan: boolean;    // 槍槓
  isHaitei: boolean;     // 海底/河底
  isRinshan: boolean;    // 岭上开花
  turnCount: number;
}

function checkYakuman(ctx: WinContext, hand14: TileCode[]): YakuResult[] {
  const results: YakuResult[] = [];
  const { hand13, winTile, melds, player, winType } = ctx;
  const isOpen = melds.length > 0;

  // 天和（庄家第一摸自摸和）
  if (player.wind === 'east' && ctx.isFirstDraw && winType === 'tsumo' && !isOpen) {
    results.push(yakuman('tenhou'));
    return results;
  }

  // 地和（子家第一摸自摸和）
  if (player.wind !== 'east' && ctx.isFirstDraw && winType === 'tsumo' && !isOpen) {
    results.push(yakuman('chiihou'));
    return results;
  }

  // 国士无双
  if (!isOpen && isKokushi(hand14)) {
    if (isKokushiThirteenWait(hand13, winTile)) {
      results.push(yakuman('kokushiThirteen', 2));
    } else {
      results.push(yakuman('kokushi'));
    }
    return results;
  }

  // 九莲宝灯（1112345678999 同色）
  if (!isOpen) {
    const chuurenResult = checkChuurenpoutou(hand14, winTile);
    if (chuurenResult) {
      results.push(chuurenResult);
    }
  }

  // 四杠子
  const kanCount = melds.filter(m => ['minkan', 'ankan', 'kakan'].includes(m.type)).length;
  if (kanCount === 4) {
    results.push(yakuman('suukantsu'));
    return results;
  }

  // 从手牌分解来检查
  const decomps = getAllDecompositions(hand14, melds);

  // 四暗刻
  const suuankouResult = checkSuuankou(hand14, melds, winTile, winType, decomps);
  if (suuankouResult) results.push(suuankouResult);

  // 大三元
  if (checkDaisangen(decomps)) results.push(yakuman('daisangen'));

  // 字一色
  if (hand14.every(c => !isNumericSuit(c))) results.push(yakuman('tsuiisou'));

  // 绿一色
  if (hand14.every(c => isGreenTile(c))) results.push(yakuman('ryuuiisou'));

  // 清老头
  if (hand14.every(c => isTerminal(c))) results.push(yakuman('chinroutou'));

  // 小四喜/大四喜
  const suushiiResult = checkSuushii(decomps);
  if (suushiiResult) results.push(suushiiResult);

  return results;
}

function checkChuurenpoutou(hand14: TileCode[], winTile: TileCode): YakuResult | null {
  // 检查是否为九莲宝灯
  const suits = ['man', 'pin', 'sou'] as const;
  for (const suit of suits) {
    // 标准型：1112345678999 + 任意一张同色
    const suitCodes = hand14.filter(c => getSuit(c) === suit).map(getNumber).sort((a, b) => a - b);
    if (suitCodes.length !== 14) continue;

    const counts = new Array(10).fill(0);
    for (const n of suitCodes) counts[n]++;

    const base_pattern = [0, 3, 1, 1, 1, 1, 1, 1, 1, 3];
    let valid = true;
    for (let n = 1; n <= 9; n++) {
      if (counts[n] < base_pattern[n]) { valid = false; break; }
    }
    if (!valid) continue;

    // 检查是否为纯正九莲（等待牌是13种之一各个位置）
    const winNum = getNumber(winTile);
    const nineWaits = counts[winNum] === base_pattern[winNum] + 1;
    if (nineWaits) {
      return yakuman('chuurenNineWait', 2);
    } else {
      return yakuman('chuurenpoutou');
    }
  }
  return null;
}

function checkSuuankou(
  _hand14: TileCode[], _melds: Meld[], winTile: TileCode,
  winType: 'tsumo' | 'ron', decomps: { jantai: TileCode; mentsu: MentsuBlock[] }[]
): YakuResult | null {
  for (const decomp of decomps) {
    const closedKoutsu = decomp.mentsu.filter(m => m.type === 'koutsu' && !m.isOpen);
    if (closedKoutsu.length === 4) {
      // 四暗刻单骑：和牌牌是雀头（单骑等待）
      if (decomp.jantai === winTile && winType === 'ron') {
        // 单骑等待荣和也算四暗刻单骑
        return yakuman('suuankouTanki', 2);
      }
      if (winType === 'tsumo') {
        return yakuman('suuankou');
      }
      // 荣和时需要判断：和牌完成的是刻子还是单骑
      const winInKoutsu = closedKoutsu.some(m => m.codes.includes(winTile));
      if (winInKoutsu) {
        // 荣和完成刻子不算四暗刻，算三暗刻
        continue;
      }
      return yakuman('suuankou');
    }
  }
  return null;
}

function checkDaisangen(decomps: { mentsu: MentsuBlock[] }[]): boolean {
  return decomps.some(d => {
    const dragonKoutsu = d.mentsu.filter(m =>
      (m.type === 'koutsu' || m.type === 'kantsu') && isDragon(m.codes[0])
    );
    return dragonKoutsu.length === 3;
  });
}

function checkSuushii(decomps: { jantai: TileCode; mentsu: MentsuBlock[] }[]): YakuResult | null {
  for (const d of decomps) {
    const windKoutsu = d.mentsu.filter(m =>
      (m.type === 'koutsu' || m.type === 'kantsu') && isWind(m.codes[0])
    );
    if (windKoutsu.length === 4) return yakuman('daisuushii', 2);
    if (windKoutsu.length === 3 && isWind(d.jantai)) return yakuman('shousuushii');
  }
  return null;
}

// ─── 普通役检查 ───────────────────────────────────────────────

function checkNormalYaku(ctx: WinContext, hand14: TileCode[]): YakuResult[] {
  const results: YakuResult[] = [];
  const { melds, player, roundWind, winType } = ctx;
  const isOpen = melds.length > 0;
  const allCodes = hand14;

  // 七对子
  if (!isOpen && isChiitoitsu(hand14)) {
    results.push(yaku('chiitoitsu', 2));
    // 七对子不能和其他役叠加，单独返回（除了宝牌类）
    // 但实际上七对子可以和断幺九、混一色等叠加
    // 检查断幺九
    if (hand14.every(c => isSimple(c))) results.push(yaku('tanyao', 1));
    // 检查混一色/清一色
    const { suit, hasHonor } = hasOnlyOneNumericSuit(hand14);
    if (suit && !hasHonor) results.push(yaku('chinitsu', isOpen ? 5 : 6));
    else if (suit && hasHonor) results.push(yaku('honitsu', isOpen ? 2 : 3));
    // 立直相关
    if (player.isRiichi) {
      if (player.isDoubleRiichi) results.push(yaku('doubleRiichi', 2));
      else results.push(yaku('riichi', 1));
      if (player.ippatsuAvailable) results.push(yaku('ippatsu', 1));
    }
    if (ctx.isHaitei) results.push(yaku(winType === 'tsumo' ? 'haitei' : 'houtei', 1));
    return results;
  }

  // 获取手牌分解
  const decomps = getAllDecompositions(hand14, melds);
  if (decomps.length === 0) return results;

  // 立直/双立直/一发
  if (player.isRiichi) {
    if (player.isDoubleRiichi) results.push(yaku('doubleRiichi', 2));
    else results.push(yaku('riichi', 1));
    if (player.ippatsuAvailable) results.push(yaku('ippatsu', 1));
  }

  // 门前清自摸
  if (!isOpen && winType === 'tsumo') results.push(yaku('menzenTsumo', 1));

  // 断幺九
  if (allCodes.every(c => isSimple(c))) results.push(yaku('tanyao', 1));

  // 海底/河底
  if (ctx.isHaitei) results.push(yaku(winType === 'tsumo' ? 'haitei' : 'houtei', 1));

  // 岭上开花
  if (ctx.isRinshan) results.push(yaku('rinshan', 1));

  // 槍槓
  if (ctx.isChankan) results.push(yaku('chankan', 1));

  // 役牌
  if (allCodes.filter(c => c === 51).length >= 3 ||
    melds.some(m => (m.type === 'pon' || m.type === 'minkan') && m.tiles[0].code === 51)) {
    results.push(yaku('yakuhaiHaku', 1));
  }
  if (allCodes.filter(c => c === 52).length >= 3 ||
    melds.some(m => (m.type === 'pon' || m.type === 'minkan') && m.tiles[0].code === 52)) {
    results.push(yaku('yakuhaiHatsu', 1));
  }
  if (allCodes.filter(c => c === 53).length >= 3 ||
    melds.some(m => (m.type === 'pon' || m.type === 'minkan') && m.tiles[0].code === 53)) {
    results.push(yaku('yakuhaiChun', 1));
  }

  const jikazeCode = windToCode(player.wind);
  const bakazeCode = windToCode(roundWind);
  if (allCodes.filter(c => c === jikazeCode).length >= 3 ||
    melds.some(m => (m.type === 'pon' || m.type === 'minkan') && m.tiles[0].code === jikazeCode)) {
    results.push(yaku('yakuhaiJikaze', 1));
  }
  if (jikazeCode !== bakazeCode && (
    allCodes.filter(c => c === bakazeCode).length >= 3 ||
    melds.some(m => (m.type === 'pon' || m.type === 'minkan') && m.tiles[0].code === bakazeCode)
  )) {
    results.push(yaku('yakuhaiBakaze', 1));
  }

  // 以下需要分解
  for (const decomp of decomps) {
    const yakuForDecomp = checkDecompYaku(decomp, ctx, isOpen, allCodes);
    // 取番数最多的分解
    const currentTotal = results.reduce((s, y) => s + y.han, 0);
    const newTotal = yakuForDecomp.reduce((s, y) => s + y.han, 0);
    if (newTotal > currentTotal - results.filter(r =>
      ['riichi', 'doubleRiichi', 'ippatsu', 'menzenTsumo', 'tanyao',
        'yakuhaiHaku', 'yakuhaiHatsu', 'yakuhaiChun', 'yakuhaiJikaze', 'yakuhaiBakaze',
        'haitei', 'houtei', 'rinshan', 'chankan'].includes(r.name)
    ).reduce((s, y) => s + y.han, 0)) {
      // 保留固定役，替换分解相关的役
      const fixedYaku = results.filter(r =>
        ['riichi', 'doubleRiichi', 'ippatsu', 'menzenTsumo', 'tanyao',
          'yakuhaiHaku', 'yakuhaiHatsu', 'yakuhaiChun', 'yakuhaiJikaze', 'yakuhaiBakaze',
          'haitei', 'houtei', 'rinshan', 'chankan'].includes(r.name)
      );
      results.length = 0;
      results.push(...fixedYaku, ...yakuForDecomp);
    }
    break; // 取第一个有效分解（可优化为取最优）
  }

  return results;
}

function checkDecompYaku(
  decomp: { jantai: TileCode; mentsu: MentsuBlock[] },
  ctx: WinContext,
  isOpen: boolean,
  allCodes: TileCode[]
): YakuResult[] {
  const results: YakuResult[] = [];
  const { winTile } = ctx;
  const mentsu = decomp.mentsu;
  const allMentsuCodes = mentsu.flatMap(m => m.codes);

  // 平和（门前限定）
  if (!isOpen) {
    const allShuntsu = mentsu.filter(m => !m.isOpen).every(m => m.type === 'shuntsu')
      && mentsu.filter(m => m.isOpen).length === 0;
    const noYakuhaiJantai = !isDragon(decomp.jantai) &&
      decomp.jantai !== windToCode(ctx.player.wind) &&
      decomp.jantai !== windToCode(ctx.roundWind);
    const waitType = getWaitType(decomp, winTile);
    const isRyanmen = waitType === 'ryanmen';
    if (allShuntsu && noYakuhaiJantai && isRyanmen) {
      results.push(yaku('pinfu', 1));
    }
  }

  // 一盃口（门前限定）
  if (!isOpen) {
    const shuntsuList = mentsu.filter(m => m.type === 'shuntsu').map(m => m.codes.join('-'));
    const hasDuplicate = shuntsuList.length !== new Set(shuntsuList).size;
    if (hasDuplicate) {
      // 检查是否二盃口
      const freq: Record<string, number> = {};
      for (const s of shuntsuList) freq[s] = (freq[s] ?? 0) + 1;
      const pairs = Object.values(freq).filter(v => v >= 2).length;
      if (pairs >= 2) {
        results.push(yaku('ryanpeiko', 3));
      } else {
        results.push(yaku('iipeiko', 1));
      }
    }
  }

  // 混全带幺（每个面子含幺九字）
  const allBlockCodes = [...allMentsuCodes, decomp.jantai, decomp.jantai];
  const chantaValid = mentsu.every(m => m.codes.some(c => isTerminalOrHonor(c)))
    && isTerminalOrHonor(decomp.jantai)
    && mentsu.some(m => m.codes.some(c => isTerminal(c)) || !isWind(m.codes[0]) && !isDragon(m.codes[0]));
  if (chantaValid) {
    // 是否纯全带幺（无字牌）
    const noChinchantsu = allBlockCodes.every(c => isNumericSuit(c));
    if (noChinchantsu) {
      results.push(yaku('junchan', isOpen ? 2 : 3));
    } else {
      results.push(yaku('chanta', isOpen ? 1 : 2));
    }
  }

  // 一气通贯
  for (const suit of ['man', 'pin', 'sou'] as const) {
    const base = suit === 'man' ? 10 : suit === 'pin' ? 20 : 30;
    const has123 = mentsu.some(m => m.type === 'shuntsu' &&
      m.codes[0] === base + 1 && m.codes[1] === base + 2 && m.codes[2] === base + 3);
    const has456 = mentsu.some(m => m.type === 'shuntsu' &&
      m.codes[0] === base + 4 && m.codes[1] === base + 5 && m.codes[2] === base + 6);
    const has789 = mentsu.some(m => m.type === 'shuntsu' &&
      m.codes[0] === base + 7 && m.codes[1] === base + 8 && m.codes[2] === base + 9);
    if (has123 && has456 && has789) {
      results.push(yaku('ittsu', isOpen ? 1 : 2));
      break;
    }
  }

  // 三色同顺
  const shuntsuBySuit: Record<string, string[]> = { man: [], pin: [], sou: [] };
  for (const m of mentsu) {
    if (m.type !== 'shuntsu') continue;
    const suit = getSuit(m.codes[0]);
    if (suit === 'man' || suit === 'pin' || suit === 'sou') {
      shuntsuBySuit[suit].push(m.codes.map(getNumber).join('-'));
    }
  }
  outer: for (const pattern of shuntsuBySuit.man) {
    if (shuntsuBySuit.pin.includes(pattern) && shuntsuBySuit.sou.includes(pattern)) {
      results.push(yaku('sanshokuDoujun', isOpen ? 1 : 2));
      break outer;
    }
  }

  // 三色同刻
  const koutsuNums: Record<string, Set<number>> = { man: new Set(), pin: new Set(), sou: new Set() };
  for (const m of mentsu) {
    if (m.type !== 'koutsu' && m.type !== 'kantsu') continue;
    const suit = getSuit(m.codes[0]);
    if (suit !== 'wind' && suit !== 'dragon') koutsuNums[suit].add(getNumber(m.codes[0]));
  }
  for (const num of koutsuNums.man) {
    if (koutsuNums.pin.has(num) && koutsuNums.sou.has(num)) {
      results.push(yaku('sanshokuDoukou', 2));
      break;
    }
  }

  // 三杠子
  const kanCount = mentsu.filter(m => m.type === 'kantsu').length;
  if (kanCount >= 3) results.push(yaku('sankantsu', 2));

  // 对对和
  const allKoutsu = mentsu.every(m => m.type === 'koutsu' || m.type === 'kantsu');
  if (allKoutsu) results.push(yaku('toitoi', 2));

  // 三暗刻
  const closedKoutsu = mentsu.filter(m => (m.type === 'koutsu' || m.type === 'kantsu') && !m.isOpen);
  if (closedKoutsu.length >= 3) results.push(yaku('sanankou', 2));

  // 小三元（两副三元+三元雀头）
  const dragonKoutsu = mentsu.filter(m => (m.type === 'koutsu' || m.type === 'kantsu') && isDragon(m.codes[0]));
  if (dragonKoutsu.length === 2 && isDragon(decomp.jantai)) results.push(yaku('shousangen', 2));

  // 混老头
  const allTermHonor = allBlockCodes.every(c => isTerminalOrHonor(c));
  if (allTermHonor && !allBlockCodes.every(c => isTerminal(c))) {
    results.push(yaku('honroutou', 2));
  }

  // 混一色/清一色
  const { suit, hasHonor } = hasOnlyOneNumericSuit(allCodes);
  if (suit && !hasHonor) results.push(yaku('chinitsu', isOpen ? 5 : 6));
  else if (suit && hasHonor) results.push(yaku('honitsu', isOpen ? 2 : 3));

  return results;
}

// ─── 主入口 ───────────────────────────────────────────────────

export interface DetectYakuInput {
  hand13: TileCode[];
  winTile: TileCode;
  melds: Meld[];
  player: PlayerState;
  roundWind: Wind;
  winType: 'tsumo' | 'ron';
  isFirstDraw: boolean;
  isChankan: boolean;
  isHaitei: boolean;
  isRinshan: boolean;
  turnCount: number;
}

export function detectYaku(input: DetectYakuInput): YakuResult[] {
  const hand14 = [...input.hand13, input.winTile];
  const ctx: WinContext = { ...input };

  // 先检查役满
  const yakumanResults = checkYakuman(ctx, hand14);
  if (yakumanResults.length > 0) return yakumanResults;

  // 普通役
  return checkNormalYaku(ctx, hand14);
}

export { YAKU_NAMES };
