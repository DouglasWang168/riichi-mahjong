// ============================================================
// 牌面工具函数
// ============================================================
import type { TileCode, Tile, Wind } from '../types/mahjong';

let tileIdCounter = 0;
export function createTile(code: TileCode, isAka?: boolean): Tile {
  return { id: `t${++tileIdCounter}`, code, isAka };
}

// 判断牌种
export function getSuit(code: TileCode): 'man' | 'pin' | 'sou' | 'wind' | 'dragon' {
  if (code >= 11 && code <= 19) return 'man';
  if (code >= 21 && code <= 29) return 'pin';
  if (code >= 31 && code <= 39) return 'sou';
  if (code >= 41 && code <= 44) return 'wind';
  return 'dragon';
}

export function getNumber(code: TileCode): number {
  if (code >= 11 && code <= 19) return code - 10;
  if (code >= 21 && code <= 29) return code - 20;
  if (code >= 31 && code <= 39) return code - 30;
  return 0;
}

export function isNumericSuit(code: TileCode): boolean {
  return code >= 11 && code <= 39;
}

export function isHonor(code: TileCode): boolean {
  return code >= 41;
}

export function isTerminal(code: TileCode): boolean {
  if (!isNumericSuit(code)) return false;
  const n = getNumber(code);
  return n === 1 || n === 9;
}

export function isTerminalOrHonor(code: TileCode): boolean {
  return isTerminal(code) || isHonor(code);
}

export function isSimple(code: TileCode): boolean {
  if (!isNumericSuit(code)) return false;
  const n = getNumber(code);
  return n >= 2 && n <= 8;
}

export function isDragon(code: TileCode): boolean {
  return code >= 51 && code <= 53;
}

export function isWind(code: TileCode): boolean {
  return code >= 41 && code <= 44;
}

// 从风向枚举获取牌码
export function windToCode(wind: Wind): TileCode {
  const map: Record<Wind, TileCode> = { east: 41, south: 42, west: 43, north: 44 };
  return map[wind];
}

export function codeToWind(code: TileCode): Wind | null {
  const map: Record<number, Wind> = { 41: 'east', 42: 'south', 43: 'west', 44: 'north' };
  return map[code] ?? null;
}

// 内部索引（用于向听算法）
// 0-8: 1m-9m, 9-17: 1p-9p, 18-26: 1s-9s, 27-30: 东南西北, 31-33: 白发中
export function codeToIdx(code: TileCode): number {
  if (code >= 11 && code <= 19) return code - 11;
  if (code >= 21 && code <= 29) return code - 21 + 9;
  if (code >= 31 && code <= 39) return code - 31 + 18;
  if (code >= 41 && code <= 44) return code - 41 + 27;
  if (code >= 51 && code <= 53) return code - 51 + 31;
  throw new Error(`Invalid code: ${code}`);
}

export function idxToCode(idx: number): TileCode {
  if (idx < 9) return idx + 11;
  if (idx < 18) return idx - 9 + 21;
  if (idx < 27) return idx - 18 + 31;
  if (idx < 31) return idx - 27 + 41;
  return idx - 31 + 51;
}

// 判断两张牌是否同色（数牌）
export function sameSuit(a: TileCode, b: TileCode): boolean {
  return isNumericSuit(a) && isNumericSuit(b) && getSuit(a) === getSuit(b);
}

// 从宝牌指示牌推算宝牌（指示牌+1，绕回）
export function getDoraFromIndicator(indicator: TileCode): TileCode {
  const suit = getSuit(indicator);
  if (suit === 'man') return indicator === 19 ? 11 : indicator + 1;
  if (suit === 'pin') return indicator === 29 ? 21 : indicator + 1;
  if (suit === 'sou') return indicator === 39 ? 31 : indicator + 1;
  if (suit === 'wind') return indicator === 44 ? 41 : indicator + 1;
  // dragon: 白→发→中→白
  if (indicator === 51) return 52;
  if (indicator === 52) return 53;
  return 51;
}

// 计算手牌（含摸牌）的宝牌数量（不含赤宝牌）
export function countDora(tiles: Tile[], doraIndicators: Tile[]): number {
  return countDoraCodes(tiles.map(t => t.code), doraIndicators);
}

// 重复的宝牌指示牌各计一次。
export function countDoraCodes(codes: TileCode[], indicators: { code: TileCode }[]): number {
  return indicators.reduce((sum, t) => {
    const dora = getDoraFromIndicator(t.code);
    return sum + codes.filter(c => c === dora).length;
  }, 0);
}

export function countAkaDora(tiles: Tile[]): number {
  return tiles.filter(t => t.isAka).length;
}

// 牌的排序比较函数
export function compareTiles(a: TileCode, b: TileCode): number {
  return a - b;
}

// 排序手牌
export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => compareTiles(a.code, b.code));
}

// 牌的中文显示名
export function getTileDisplayName(code: TileCode, isAka?: boolean): string {
  if (code >= 11 && code <= 19) return `${code - 10}万`;
  if (code >= 21 && code <= 29) return `${code - 20}筒`;
  if (code >= 31 && code <= 39) return `${code - 30}索`;
  const honorMap: Record<number, string> = {
    41: '东', 42: '南', 43: '西', 44: '北',
    51: '白', 52: '发', 53: '中'
  };
  const base = honorMap[code] ?? '?';
  return isAka ? `★${base}` : base;
}

// 获取牌的短名（用于log）
export function getTileShort(code: TileCode): string {
  return getTileDisplayName(code);
}

// 判断两牌码是否同类
export function isSameCode(a: TileCode, b: TileCode): boolean {
  return a === b;
}

// 绿一色判定：2s/3s/4s/6s/8s/发
const GREEN_TILES: TileCode[] = [32, 33, 34, 36, 38, 52];
export function isGreenTile(code: TileCode): boolean {
  return GREEN_TILES.includes(code);
}

// 国士幺九牌
export const KOKUSHI_TILES: TileCode[] = [11, 19, 21, 29, 31, 39, 41, 42, 43, 44, 51, 52, 53];
