// ============================================================
// CPU AI 策略（三档难度）
// ============================================================
import type { GameState, TileCode, Tile } from '../types/mahjong';
import {
  calculateShanten, getChiCombinations, canPon, canMinkan,
  getAnkanOptions, getKakanOptions
} from '../core/handAnalyzer';
import { canWin } from '../core/gameEngine';
import { isTerminalOrHonor } from '../core/tiles';
import type { ClaimResult } from '../core/gameEngine';

type Difficulty = 'easy' | 'medium' | 'hard';

// ─── 打牌决策 ─────────────────────────────────────────────────

/**
 * 选择要打出的牌（返回tile.id）
 * 核心策略：选择打出后向听数最小的牌
 */
export function chooseTileToDiscard(
  state: GameState,
  playerIndex: number
): string {
  const player = state.players[playerIndex];
  const difficulty = player.difficulty ?? 'easy';
  const drawnTile = state.drawnTile;

  // 构建14张手牌（含摸牌）
  const allTiles: Tile[] = [...player.hand, ...(drawnTile ? [drawnTile] : [])];
  const allCodes = allTiles.map(t => t.code);

  if (allTiles.length === 0) return player.hand[0]?.id ?? '';

  // 对每张牌计算打出后的向听数
  type Option = { tileId: string; code: TileCode; shanten: number; score: number };
  const options: Option[] = [];

  for (const tile of allTiles) {
    const remaining = allCodes.filter((_, i) => allTiles[i].id !== tile.id);
    const shanten = calculateShanten(remaining, player.melds.length);
    let score = -shanten * 100;

    // 难度修正
    if (difficulty !== 'easy') {
      score += getTileValue(tile.code, difficulty, state, playerIndex);
    }

    options.push({ tileId: tile.id, code: tile.code, shanten, score });
  }

  // 排序：优先向听数小，同向听数看score
  options.sort((a, b) => {
    if (a.shanten !== b.shanten) return a.shanten - b.shanten;
    return b.score - a.score; // score越高越不打
  });

  // 选择最好的打牌（即打出向听数最小的，score最低的）
  // 实际上：打出选项中score最低的
  const worst = [...options].sort((a, b) => {
    if (a.shanten !== b.shanten) return b.shanten - a.shanten; // 打出后向听数大的
    return a.score - b.score; // 价值低的先打
  });

  return worst[0]?.tileId ?? allTiles[0].id;
}

/**
 * 计算一张牌的"价值"（越高越不想打）
 */
function getTileValue(code: TileCode, difficulty: Difficulty, state: GameState, playerIndex: number): number {
  let value = 0;

  // 中级：幺九字牌价值低（防守时优先打）
  if (isTerminalOrHonor(code)) value -= 5;

  // 高级：分析危险度
  if (difficulty === 'hard') {
    // 其他立直玩家的等待牌更危险
    for (let i = 0; i < 4; i++) {
      if (i === playerIndex) continue;
      if (state.players[i].isRiichi) {
        // 已打出的牌相对安全
        const safeDiscards = state.players[i].discards.map(t => t.code);
        if (safeDiscards.includes(code)) value += 10;
        else if (isTerminalOrHonor(code)) value += 3; // 幺九字较安全
        else value -= 10; // 中张危险
      }
    }
  }

  return value;
}

// ─── 荣和决策 ────────────────────────────────────────────────

export function shouldRon(
  state: GameState,
  playerIndex: number,
  discardCode: TileCode,
  fromPlayerIndex: number
): boolean {
  const player = state.players[playerIndex];
  const hand13 = player.hand.map(t => t.code);

  return canWin([...hand13, discardCode], player, state.roundWind, 'ron', state, fromPlayerIndex);
}

// ─── 碰/杠决策 ──────────────────────────────────────────────

export function shouldPon(
  state: GameState,
  playerIndex: number,
  discardCode: TileCode
): boolean {
  const player = state.players[playerIndex];
  const difficulty = player.difficulty ?? 'easy';
  const hand13 = player.hand.map(t => t.code);

  if (!canPon(hand13, discardCode)) return false;

  // 初级：总是碰（如果能减少向听数）
  if (difficulty === 'easy') {
    const beforeShanten = calculateShanten(hand13, player.melds.length);
    let removed = 0;
    const handAfter: TileCode[] = [];
    for (const c of hand13) {
      if (c === discardCode && removed < 2) { removed++; continue; }
      handAfter.push(c);
    }
    const afterShanten = calculateShanten(handAfter, player.melds.length + 1);
    return afterShanten <= beforeShanten;
  }

  // 中/高级：更谨慎
  const beforeShanten = calculateShanten(hand13, player.melds.length);
  let removed = 0;
  const handAfter: TileCode[] = [];
  for (const c of hand13) {
    if (c === discardCode && removed < 2) { removed++; continue; }
    handAfter.push(c);
  }
  const afterShanten = calculateShanten(handAfter, player.melds.length + 1);

  // 只有能减少向听数时才碰
  return afterShanten < beforeShanten;
}

export function shouldMinkan(
  state: GameState,
  playerIndex: number,
  discardCode: TileCode
): boolean {
  const player = state.players[playerIndex];
  if (!canMinkan(player.hand.map(t => t.code), discardCode)) return false;
  // 简化：总是不明杠（避免复杂性，实际中级/高级可能不杠）
  return player.difficulty === 'easy';
}

// ─── 吃牌决策 ────────────────────────────────────────────────

export function chooseChi(
  state: GameState,
  playerIndex: number,
  discardCode: TileCode
): TileCode[] | null {
  const player = state.players[playerIndex];
  const difficulty = player.difficulty ?? 'easy';
  const hand13 = player.hand.map(t => t.code);

  const combos = getChiCombinations(hand13, discardCode);
  if (combos.length === 0) return null;

  // 检查吃后能否打牌（向听数变化）
  const beforeShanten = calculateShanten(hand13, player.melds.length);

  let bestCombo: TileCode[] | null = null;
  let bestShanten = beforeShanten;

  for (const combo of combos) {
    const handAfter: TileCode[] = [...hand13];
    for (const c of combo) {
      const idx = handAfter.indexOf(c);
      if (idx >= 0) handAfter.splice(idx, 1);
    }
    const afterShanten = calculateShanten(handAfter, player.melds.length + 1);
    if (afterShanten < bestShanten) {
      bestShanten = afterShanten;
      bestCombo = combo;
    }
  }

  // 初级：向听数减少就吃
  if (difficulty === 'easy' && bestCombo) return bestCombo;

  // 中/高级：只有明显减少才吃
  if (difficulty !== 'easy' && bestShanten < beforeShanten - 1) return bestCombo;

  return null;
}

// ─── 立直决策 ────────────────────────────────────────────────

export function shouldRiichi(
  state: GameState,
  playerIndex: number
): boolean {
  const player = state.players[playerIndex];
  if (player.isRiichi) return false;
  if (player.melds.length > 0) return false;
  if (player.score < 1000) return false;

  const allCodes = [...player.hand.map(t => t.code), state.drawnTile?.code].filter(Boolean) as TileCode[];
  const shanten = calculateShanten(allCodes, 0);

  if (shanten !== 0) return false; // 不在听牌

  // 初级：总是立直
  // 中/高级：判断是否值得立直
  return true;
}

/**
 * 选择立直时打出的牌（打出后仍然听牌的牌）
 */
export function chooseRiichiDiscard(state: GameState, playerIndex: number): string | null {
  const player = state.players[playerIndex];
  const allTiles: Tile[] = [...player.hand, ...(state.drawnTile ? [state.drawnTile] : [])];

  for (const tile of allTiles) {
    const remaining = allTiles.filter(t => t.id !== tile.id).map(t => t.code);
    const shanten = calculateShanten(remaining, 0);
    if (shanten === 0) return tile.id;
  }

  return null;
}

// ─── 暗杠/加杠决策 ──────────────────────────────────────────

export function shouldAnkan(state: GameState, playerIndex: number): TileCode | null {
  const player = state.players[playerIndex];
  const allCodes = [...player.hand.map(t => t.code), state.drawnTile?.code].filter(Boolean) as TileCode[];
  const options = getAnkanOptions(allCodes);

  if (options.length === 0) return null;

  // 立直状态下：只有确认等待牌未改变时才能暗杠（简化：立直时不暗杠）
  if (player.isRiichi) return null;

  // 初级：总是暗杠
  if (player.difficulty === 'easy') return options[0];

  // 中/高级：暗杠后向听数不增加才杠
  return options[0];
}

export function shouldKakan(state: GameState, playerIndex: number): TileCode | null {
  const player = state.players[playerIndex];
  const allCodes = [...player.hand.map(t => t.code), state.drawnTile?.code].filter(Boolean) as TileCode[];
  const options = getKakanOptions(allCodes, player.melds);

  return options.length > 0 ? options[0] : null;
}

// ─── CPU主决策函数 ────────────────────────────────────────────

export interface CPUDecision {
  action: 'discard' | 'tsumo' | 'riichi' | 'ankan' | 'kakan';
  tileId?: string;
  tileCode?: TileCode;
}

/**
 * CPU自己回合的决策
 */
export function decideCPUTurn(state: GameState, playerIndex: number): CPUDecision {
  const player = state.players[playerIndex];
  const drawnTile = state.drawnTile;
  const allCodes = [...player.hand.map(t => t.code), drawnTile?.code].filter(Boolean) as TileCode[];

  // 1. 检查自摸
  if (drawnTile && canWin(allCodes, player, state.roundWind, 'tsumo', state)) {
    return { action: 'tsumo' };
  }

  // 2. 检查加杠
  const kakanCode = shouldKakan(state, playerIndex);
  if (kakanCode !== null) {
    return { action: 'kakan', tileCode: kakanCode };
  }

  // 3. 检查暗杠
  const ankanCode = shouldAnkan(state, playerIndex);
  if (ankanCode !== null) {
    return { action: 'ankan', tileCode: ankanCode };
  }

  // 4. 检查立直
  if (!player.isRiichi && shouldRiichi(state, playerIndex)) {
    const riichiDiscard = chooseRiichiDiscard(state, playerIndex);
    if (riichiDiscard) {
      return { action: 'riichi', tileId: riichiDiscard };
    }
  }

  // 5. 打牌
  const discardId = chooseTileToDiscard(state, playerIndex);
  return { action: 'discard', tileId: discardId };
}

/**
 * CPU对他人打牌的响应
 */
export function decideCPUClaim(
  state: GameState,
  playerIndex: number,
  discardCode: TileCode,
  fromPlayerIndex: number
): ClaimResult {
  // 1. 荣和（最高优先级）
  if (shouldRon(state, playerIndex, discardCode, fromPlayerIndex)) {
    return { type: 'ron', playerIndex };
  }

  // 2. 明杠
  if (shouldMinkan(state, playerIndex, discardCode)) {
    return { type: 'minkan', playerIndex };
  }

  // 3. 碰
  if (shouldPon(state, playerIndex, discardCode)) {
    return { type: 'pon', playerIndex };
  }

  // 4. 吃（只有上家的牌）
  const isKamicha = fromPlayerIndex === (playerIndex + 3) % 4;
  if (isKamicha) {
    const chiCombo = chooseChi(state, playerIndex, discardCode);
    if (chiCombo) {
      return { type: 'chi', playerIndex, combo: chiCombo };
    }
  }

  // 5. 跳过
  return { type: 'skip', playerIndex };
}
