// ============================================================
// 牌山管理
// ============================================================
import type { Tile, TileCode } from '../types/mahjong';
import { createTile } from './tiles';

// 生成完整牌山（136张 + 3张赤宝牌替换，共136张）
export function createFullWall(): Tile[] {
  const tiles: Tile[] = [];

  // 数牌：万/筒/索，各1-9，每种4张
  const suits: [number, number][] = [
    [11, 19], // 万
    [21, 29], // 筒
    [31, 39], // 索
  ];

  for (const [start, end] of suits) {
    for (let code = start; code <= end; code++) {
      for (let i = 0; i < 4; i++) {
        tiles.push(createTile(code as TileCode));
      }
    }
  }

  // 字牌：东南西北白发中，各4张
  for (const code of [41, 42, 43, 44, 51, 52, 53] as TileCode[]) {
    for (let i = 0; i < 4; i++) {
      tiles.push(createTile(code));
    }
  }

  // 替换3张赤宝牌（5万/5筒/5索 各一张）
  const akaTargets: TileCode[] = [15, 25, 35]; // 5万/5筒/5索
  for (const target of akaTargets) {
    const idx = tiles.findIndex(t => t.code === target && !t.isAka);
    if (idx >= 0) {
      tiles[idx] = createTile(target, true);
    }
  }

  return tiles;
}

// 洗牌（Fisher-Yates）
export function shuffleWall(wall: Tile[], random = Math.random): Tile[] {
  const arr = [...wall];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 发牌结构
export interface DealResult {
  hands: Tile[][];      // 4个玩家的手牌，各13张
  wall: Tile[];         // 剩余牌山（去掉发牌和王牌后）
  deadWall: Tile[];     // 王牌（14张，最后14张）
  doraIndicators: Tile[];    // 宝牌指示牌（已翻开一张）
  uraDoraIndicators: Tile[]; // 里宝牌指示牌（全部待翻）
}

/**
 * 执行发牌
 * 王牌固定为牌山末尾14张（deadWall[0]是第一个宝牌指示牌，deadWall[1]是第一个里宝牌）
 * 杠牌从deadWall[13]开始往前取
 */
export function dealTiles(shuffled: Tile[]): DealResult {
  const all = [...shuffled];

  // 末尾14张为王牌
  const deadWall = all.splice(all.length - 14, 14);

  // 宝牌指示牌：王牌位置 0,2,4,6,8（最多5个，初始翻开第0个）
  const doraIndicators: Tile[] = [deadWall[0]];
  const uraDoraIndicators: Tile[] = [deadWall[1]]; // 初始不翻，和牌时翻

  // 发牌：每人13张（庄家额外摸1张，在游戏引擎中处理）
  const hands: Tile[][] = [[], [], [], []];
  // 按照实际麻将发牌顺序（每次4人各摸4张，最后庄家多摸1张）简化为直接各摸13张
  for (let i = 0; i < 13; i++) {
    for (let p = 0; p < 4; p++) {
      hands[p].push(all.shift()!);
    }
  }

  return {
    hands,
    wall: all,
    deadWall,
    doraIndicators,
    uraDoraIndicators,
  };
}

// 从牌山顶摸一张牌
export function drawFromWall(wall: Tile[]): { tile: Tile; remaining: Tile[] } | null {
  if (wall.length === 0) return null;
  const [tile, ...remaining] = wall;
  return { tile, remaining };
}

// 从王牌摸岭上牌（从后往前第一张可用的）
// deadWall[13]往deadWall[10]为岭上牌区域（最多4张杠）
export function drawFromDeadWall(
  deadWall: Tile[],
  kanDrawsUsed: number
): { tile: Tile; newDeadWall: Tile[] } | null {
  // 岭上牌从王牌末尾取（deadWall[13], [12], [11], [10]）
  const idx = 13 - kanDrawsUsed;
  if (idx < 10 || !deadWall[idx]) return null; // 王牌耗尽
  const tile = deadWall[idx];
  const newDeadWall = [...deadWall];
  // 翻开下一张宝牌指示牌（偶数位置）
  return { tile, newDeadWall };
}

// 翻开新宝牌指示牌（杠后）
export function revealNewDora(
  deadWall: Tile[],
  currentDoraCount: number
): Tile | null {
  // 宝牌指示牌在 deadWall[0], [2], [4], [6], [8]
  const nextPos = currentDoraCount * 2;
  if (nextPos >= 10) return null;
  return deadWall[nextPos];
}

// 翻开里宝牌（和牌时）
export function getUraDoraIndicators(
  deadWall: Tile[],
  indicatorCount: number
): Tile[] {
  const result: Tile[] = [];
  for (let i = 0; i < indicatorCount && i < 5; i++) {
    result.push(deadWall[1 + i * 2]);
  }
  return result;
}
