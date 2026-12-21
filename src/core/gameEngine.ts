// ============================================================
// 游戏状态机 & 核心游戏逻辑
// ============================================================
import type {
  GameState, PlayerState, Tile, TileCode,
  ActionOption, Wind, WinResult, WinType
} from '../types/mahjong';
import { createTile, getTileShort, sortTiles } from './tiles';
import { createFullWall, shuffleWall, dealTiles, drawFromWall, drawFromDeadWall, revealNewDora, getUraDoraIndicators } from './wall';
import {
  calculateShanten, isWinningHand, getTenpaiWaits,
  getChiCombinations, canPon, canMinkan, getAnkanOptions, getKakanOptions
} from './handAnalyzer';
import { getYakuOptions } from './yakuDetector';
import { computeWinResult } from './scorer';

// Tiles and existing meld records are immutable. Copy only mutable containers.
function copyState(state: GameState): GameState {
  return {
    ...state, log: state.log.slice(), wall: state.wall.slice(), deadWall: state.deadWall.slice(),
    doraIndicators: state.doraIndicators.slice(),
    players: state.players.map(p => ({
      ...p, hand: p.hand.slice(), discards: p.discards.slice(), melds: p.melds.slice(),
    })),
  };
}

export const WINDS: Wind[] = ['east', 'south', 'west', 'north'];

// ─── 初始化 ──────────────────────────────────────────────────

export function createInitialState(): GameState {
  const players: PlayerState[] = [
    { id: 0, name: '玩家', isHuman: true, hand: [], melds: [], discards: [], score: 25000, wind: 'east', isRiichi: false, isDoubleRiichi: false, riichiTurn: -1, ippatsuAvailable: false, isFuriten: false, isRiichiFuriten: false, isTempFuriten: false, furitenTiles: [] },
    { id: 1, name: 'CPU-1（初级）', isHuman: false, difficulty: 'easy', hand: [], melds: [], discards: [], score: 25000, wind: 'south', isRiichi: false, isDoubleRiichi: false, riichiTurn: -1, ippatsuAvailable: false, isFuriten: false, isRiichiFuriten: false, isTempFuriten: false, furitenTiles: [] },
    { id: 2, name: 'CPU-2（中级）', isHuman: false, difficulty: 'medium', hand: [], melds: [], discards: [], score: 25000, wind: 'west', isRiichi: false, isDoubleRiichi: false, riichiTurn: -1, ippatsuAvailable: false, isFuriten: false, isRiichiFuriten: false, isTempFuriten: false, furitenTiles: [] },
    { id: 3, name: 'CPU-3（高级）', isHuman: false, difficulty: 'hard', hand: [], melds: [], discards: [], score: 25000, wind: 'north', isRiichi: false, isDoubleRiichi: false, riichiTurn: -1, ippatsuAvailable: false, isFuriten: false, isRiichiFuriten: false, isTempFuriten: false, furitenTiles: [] },
  ];

  return {
    phase: 'idle',
    players,
    currentPlayerIndex: 0,
    roundWind: 'east',
    roundNumber: 1,
    honba: 0,
    riichiSticks: 0,
    wall: [],
    deadWall: [],
    kanDrawsLeft: 4,
    doraIndicators: [],
    uraDoraIndicators: [],
    drawnTile: undefined,
    lastDiscard: undefined,
    lastDiscardPlayer: undefined,
    turnCount: 0,
    isFirstRound: true,
    availableActions: [],
    pendingActions: [[], [], [], []],
    waitingForPlayers: [false, false, false, false],
    winResult: undefined,
    ryuukyokuResult: undefined,
    log: [],
    isKanDraw: false,
    isRinshanWin: false,
    chankanTile: undefined,
  };
}

// ─── 开局 ────────────────────────────────────────────────────

export function startNewGame(state: GameState): GameState {
  const ns = copyState(state);

  // 重置玩家名称（根据难度）
  ns.players[1].name = `CPU-甲（${['', '初级', '中级', '高级'][1]}）`;
  ns.players[1].difficulty = 'easy';
  ns.players[2].name = 'CPU-乙（中级）';
  ns.players[2].difficulty = 'medium';
  ns.players[3].name = 'CPU-丙（高级）';
  ns.players[3].difficulty = 'hard';

  return startNewRound(ns, 0); // 东家从玩家0开始
}

export function startNewRound(state: GameState, dealerIndex: number, random = Math.random): GameState {
  const ns = copyState(state);

  // 分配风向
  for (let i = 0; i < 4; i++) {
    ns.players[(dealerIndex + i) % 4].wind = WINDS[i];
  }

  // 重置玩家状态
  for (const p of ns.players) {
    p.hand = [];
    p.melds = [];
    p.discards = [];
    p.isRiichi = false;
    p.isDoubleRiichi = false;
    p.riichiTurn = -1;
    p.riichiDiscardId = undefined;
    p.ippatsuAvailable = false;
    p.isFuriten = false;
    p.isRiichiFuriten = false;
    p.isTempFuriten = false;
    p.furitenTiles = [];
  }

  // 洗牌发牌
  const wall = shuffleWall(createFullWall(), random);
  const dealResult = dealTiles(wall);

  for (let i = 0; i < 4; i++) {
    ns.players[i].hand = sortTiles(dealResult.hands[i]);
  }

  ns.wall = dealResult.wall;
  ns.deadWall = dealResult.deadWall;
  ns.doraIndicators = dealResult.doraIndicators;
  ns.uraDoraIndicators = dealResult.uraDoraIndicators;
  ns.kanDrawsLeft = 4;
  ns.currentPlayerIndex = dealerIndex;
  ns.turnCount = 0;
  ns.isFirstRound = true;
  ns.lastDiscard = undefined;
  ns.lastDiscardPlayer = undefined;
  ns.drawnTile = undefined;
  ns.availableActions = [];
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];
  ns.winResult = undefined;
  ns.ryuukyokuResult = undefined;
  ns.log = [];
  ns.isKanDraw = false;
  ns.isRinshanWin = false;
  ns.chankanTile = undefined;

  // 庄家额外摸一张
  const drawResult = drawFromWall(ns.wall);
  if (drawResult) {
    ns.drawnTile = drawResult.tile;
    ns.wall = drawResult.remaining;
  }

  ns.phase = 'player_turn';
  ns.availableActions = getAvailableActionsForTurn(ns, dealerIndex);

  ns.log.push(`东${ns.roundNumber}局开始，庄家：${ns.players[dealerIndex].name}`);

  return ns;
}

// ─── 获取当前玩家可用操作 ────────────────────────────────────

/** A declaration is tied to a specific discard, not just a 14-tile shape. */
export function getRiichiDiscards(state: GameState, playerIndex: number): Tile[] {
  const p = state.players[playerIndex];
  if (state.phase !== 'player_turn' || state.currentPlayerIndex !== playerIndex ||
      !state.drawnTile || p.isRiichi || p.score < 1000 || state.wall.length < 4 ||
      p.melds.some(m => m.type !== 'ankan')) return [];

  const tiles = [...p.hand, state.drawnTile];
  const codes = tiles.map(t => t.code);
  if (calculateShanten(codes, p.melds.length) > 0) return [];
  const legal = new Set<TileCode>();
  for (const code of new Set(codes)) {
    const remaining = [...codes];
    remaining.splice(remaining.indexOf(code), 1);
    if (getTenpaiWaits(remaining, p.melds).length) legal.add(code);
  }
  return tiles.filter(t => legal.has(t.code));
}

function canAnkan(state: GameState, playerIndex: number, code: TileCode): boolean {
  const p = state.players[playerIndex];
  if (state.phase !== 'player_turn' || state.currentPlayerIndex !== playerIndex ||
      !state.drawnTile || !state.wall.length || state.kanDrawsLeft <= 0) return false;
  if ([...p.hand, state.drawnTile].filter(t => t.code === code).length !== 4) return false;
  if (!p.isRiichi) return true;
  if (state.drawnTile.code !== code) return false;
  const hand = p.hand.map(t => t.code);
  const before = getTenpaiWaits(hand, p.melds);
  const kan = { type: 'ankan' as const, tiles: [...p.hand, state.drawnTile].filter(t => t.code === code) };
  const after = getTenpaiWaits(hand.filter(c => c !== code), [...p.melds, kan]);
  return before.length > 0 && !before.includes(code) && before.length === after.length &&
    before.every((wait, i) => wait === after[i]);
}

export function getAvailableActionsForTurn(state: GameState, playerIndex: number): ActionOption[] {
  const actions: ActionOption[] = [];
  const player = state.players[playerIndex];
  const hand13 = player.hand.map(t => t.code);
  const drawnCode = state.drawnTile?.code;
  const hand14Codes = drawnCode ? [...hand13, drawnCode] : hand13;

  // 检查自摸
  if (drawnCode) {
    const winnable = canWin(hand14Codes, player, state.roundWind, 'tsumo', state);
    if (winnable) {
      actions.push({ type: 'tsumo', tile: state.drawnTile });
    }
  }

  // 暗杠
  const ankanOptions = getAnkanOptions(hand14Codes);
  for (const code of ankanOptions) {
    if (canAnkan(state, playerIndex, code)) {
      const tile = player.hand.find(t => t.code === code) || state.drawnTile;
      if (tile) actions.push({ type: 'ankan', tile });
    }
  }

  // 加杠
  const kakanOptions = player.isRiichi ? [] : getKakanOptions(hand14Codes, player.melds);
  for (const code of kakanOptions) {
    if (state.wall.length > 0 && state.kanDrawsLeft > 0) {
      const tile = player.hand.find(t => t.code === code) || state.drawnTile;
      if (tile) actions.push({ type: 'kakan', tile });
    }
  }

  // 立直
  for (const tile of getRiichiDiscards(state, playerIndex)) {
    actions.push({ type: 'riichi', tile });
  }

  // 打牌（总是可以）
  actions.push({ type: 'discard' });

  return actions;
}

// ─── 检查是否可以和牌 ─────────────────────────────────────────

function discardedWaits(player: PlayerState, hand: TileCode[]): TileCode[] {
  const river = new Set(player.discards.map(t => t.code));
  return getTenpaiWaits(hand, player.melds).filter(c => river.has(c));
}

function refreshFuriten(player: PlayerState) {
  player.furitenTiles = discardedWaits(player, player.hand.map(t => t.code));
  player.isFuriten = player.isRiichiFuriten || player.furitenTiles.length > 0;
}

function markMissedWins(state: GameState) {
  const tile = state.lastDiscard;
  if (!tile) return;
  for (const p of state.players) {
    if (p.id === state.lastDiscardPlayer) continue;
    // 即使无役，见逃完整和牌形也会同巡振听。
    if (!isWinningHand(p.hand.map(t => t.code), tile.code, p.melds)) continue;
    if (p.isRiichi) {
      p.isRiichiFuriten = true;
      p.isFuriten = true;
    } else {
      p.isTempFuriten = true;
    }
  }
}

export function canWin(
  hand14Codes: TileCode[],
  player: PlayerState,
  roundWind: Wind,
  winType: WinType,
  state: GameState,
  loserIndex?: number
): boolean {
  return winOptions(hand14Codes, player, roundWind, winType, state, loserIndex).length > 0;
}

function winOptions(
  hand14Codes: TileCode[], player: PlayerState, roundWind: Wind,
  winType: WinType, state: GameState, loserIndex?: number
) {
  const winTile = hand14Codes[hand14Codes.length - 1];
  const hand13Codes = hand14Codes.slice(0, -1);

  if (!isWinningHand(hand13Codes, winTile, player.melds)) return [];

  // 振听检查（荣和时）
  if (winType === 'ron') {
    if (loserIndex === player.id || player.isRiichiFuriten || player.isTempFuriten ||
        discardedWaits(player, hand13Codes).length) return [];
  }

  // 役种检查
  const isHaitei = state.wall.length === 0 && !state.isKanDraw;
  const isFirstDraw = state.isFirstRound && winType === 'tsumo' && player.discards.length === 0;

  return getYakuOptions({
    hand13: hand13Codes,
    winTile,
    melds: player.melds,
    player,
    roundWind,
    winType,
    isFirstDraw,
    isChankan: state.chankanTile?.code === winTile,
    isHaitei,
    isRinshan: state.isKanDraw && winType === 'tsumo',
    turnCount: state.turnCount,
  });
}

// ─── 打牌 ────────────────────────────────────────────────────

export function applyDiscard(state: GameState, playerIndex: number, tileId: string): GameState {
  if (state.currentPlayerIndex !== playerIndex ||
      (state.phase !== 'player_turn' && state.phase !== 'meld_discard')) return state;
  if (state.players[playerIndex].isRiichi && tileId !== state.drawnTile?.id) return state;
  return discard(state, playerIndex, tileId);
}

function discard(state: GameState, playerIndex: number, tileId: string, declaringRiichi = false): GameState {
  const ns = copyState(state);
  const player = ns.players[playerIndex];

  let tile: Tile | undefined;

  // 找到打出的牌（可能是摸牌或手牌中的某张）
  if (ns.drawnTile?.id === tileId) {
    tile = ns.drawnTile;
    ns.drawnTile = undefined;
  } else {
    const idx = player.hand.findIndex(t => t.id === tileId);
    if (idx >= 0) {
      tile = player.hand[idx];
      player.hand.splice(idx, 1);
      // 把摸到的牌加入手牌（换打）
      if (ns.drawnTile) {
        player.hand.push(ns.drawnTile);
        player.hand = sortTiles(player.hand);
        ns.drawnTile = undefined;
      }
    }
  }

  if (!tile) return state;

  player.discards.push(tile);
  ns.lastDiscard = tile;
  ns.lastDiscardPlayer = playerIndex;
  if (ns.players.every(p => p.discards.length > 0)) ns.isFirstRound = false;
  if (!declaringRiichi) player.ippatsuAvailable = false;
  ns.isKanDraw = false;

  refreshFuriten(player);

  // 检查四风连打（第一巡所有人都打了同一种风牌）
  // 已发生副露时不中断
  const firstDiscards = ns.players.map(p => p.discards[0]?.code);
  if (ns.players.every(p => !p.melds.length && p.discards.length === 1) &&
      firstDiscards.every(c => c !== undefined && c >= 41 && c <= 44 && c === firstDiscards[0])) {
    ns.phase = 'ryuukyoku';
    ns.ryuukyokuResult = {
      type: 'suufuurenda',
      tenpaiPlayers: [],
      payments: [0, 0, 0, 0],
    };
    return ns;
  }

  // 检查其他玩家的操作（荣和/碰/杠/吃）
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];

  for (let i = 0; i < 4; i++) {
    if (i === playerIndex) continue;
    const p = ns.players[i];
    const hand13i = p.hand.map(t => t.code);
    const actions: ActionOption[] = [];

    // 荣和检查
    if (canWin([...hand13i, tile.code], p, ns.roundWind, 'ron', ns, playerIndex)) {
      actions.push({ type: 'ron', tile });
    }

    // 只有非立直状态才能吃碰杠
    if (!p.isRiichi && ns.wall.length > 0) {
      // 碰
      if (canPon(hand13i, tile.code)) {
        actions.push({ type: 'pon', tile });
      }

      // 明杠
      if (ns.kanDrawsLeft > 0 && canMinkan(hand13i, tile.code)) {
        actions.push({ type: 'minkan', tile });
      }

      // 吃（只能吃上家打出的牌）
      if (i === (playerIndex + 1) % 4) {
        const chiCombos = getChiCombinations(hand13i, tile.code);
        if (chiCombos.length > 0) {
          actions.push({ type: 'chi', tile, chiCombos });
        }
      }
    }

    if (actions.length > 0) {
      ns.pendingActions[i] = actions;
      ns.waitingForPlayers[i] = true;
    }
  }

  // 跳过选项
  for (let i = 0; i < 4; i++) {
    if (ns.waitingForPlayers[i]) {
      ns.pendingActions[i].push({ type: 'skip' });
    }
  }

  if (ns.waitingForPlayers.some(w => w)) {
    ns.phase = 'discard_wait';
    ns.availableActions = [];
  } else {
    // 无人响应，直接下家摸牌
    markMissedWins(ns);
    return advanceToNextPlayer(ns, playerIndex);
  }

  ns.log.push(`${player.name}打出${getTileShort(tile.code)}`);

  return ns;
}

// ─── 下家摸牌 ────────────────────────────────────────────────

export function advanceToNextPlayer(state: GameState, fromPlayerIndex: number): GameState {
  const ns = copyState(state);

  // 检查牌山是否耗尽
  if (ns.wall.length === 0) {
    return handleRyuukyoku(ns);
  }

  const nextIdx = (fromPlayerIndex + 1) % 4;
  ns.currentPlayerIndex = nextIdx;
  ns.turnCount++;

  // 清空所有等待状态，进入新回合
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];

  const drawResult = drawFromWall(ns.wall);
  if (!drawResult) return handleRyuukyoku(ns);

  ns.drawnTile = drawResult.tile;
  ns.wall = drawResult.remaining;
  ns.isKanDraw = false;

  // 清除临时振听
  ns.players[nextIdx].isTempFuriten = false;

  // 检查九种九牌（第一巡）
  if (ns.isFirstRound && ns.players[nextIdx].isHuman) {
    const hand14 = [...ns.players[nextIdx].hand.map(t => t.code), ns.drawnTile.code];
    const uniqueYaochuha = new Set(hand14.filter(c => c >= 41 || c === 11 || c === 19 || c === 21 || c === 29 || c === 31 || c === 39)).size;
    if (uniqueYaochuha >= 9) {
      // 允许玩家选择九种九牌流局（通过availableActions传递）
      // 实际实现中通过UI提示
    }
  }

  ns.phase = 'player_turn';
  ns.availableActions = getAvailableActionsForTurn(ns, nextIdx);

  return ns;
}

// ─── 声明立直 ────────────────────────────────────────────────

export function applyRiichi(state: GameState, playerIndex: number, discardTileId: string): GameState {
  if (!getRiichiDiscards(state, playerIndex).some(t => t.id === discardTileId)) return state;
  const ns = copyState(state);
  const player = ns.players[playerIndex];

  // 扣立直棒
  player.score -= 1000;
  ns.riichiSticks++;

  // 标记立直状态
  player.isRiichi = true;
  player.isDoubleRiichi = ns.isFirstRound && player.discards.length === 0;
  player.riichiTurn = ns.turnCount;
  player.riichiDiscardId = discardTileId;
  player.ippatsuAvailable = true;

  ns.log.push(`${player.name}立直！`);

  // 打出立直声明牌
  return discard(ns, playerIndex, discardTileId, true);
}

// ─── 碰牌 ────────────────────────────────────────────────────

function interruptFirstTurn(state: GameState, caller: PlayerState) {
  state.isFirstRound = false;
  caller.isTempFuriten = false;
  for (const p of state.players) p.ippatsuAvailable = false;
}

export function applyPon(state: GameState, playerIndex: number, fromPlayerIndex: number): GameState {
  const ns = copyState(state);
  const player = ns.players[playerIndex];
  const tile = ns.lastDiscard!;

  // 从手牌中收集并移除两张相同的牌（先收集再过滤，避免二次查找时手牌已变）
  const ponTiles: Tile[] = [];
  const newHand: Tile[] = [];
  for (const t of player.hand) {
    if (t.code === tile.code && ponTiles.length < 2) {
      ponTiles.push(t);
    } else {
      newHand.push(t);
    }
  }
  player.hand = newHand;

  const relativeFrom = ((fromPlayerIndex - playerIndex + 4) % 4) as 1 | 2 | 3;
  player.melds.push({
    type: 'pon',
    tiles: [tile, ponTiles[0], ponTiles[1]],
    calledTile: tile,
    calledFrom: relativeFrom,
  });

  interruptFirstTurn(ns, player);

  ns.phase = 'meld_discard';
  ns.currentPlayerIndex = playerIndex;
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];
  ns.availableActions = [{ type: 'discard' }];

  ns.log.push(`${player.name}碰了${getTileShort(tile.code)}`);

  return ns;
}

// ─── 吃牌 ────────────────────────────────────────────────────

export function applyChi(state: GameState, playerIndex: number, combo: TileCode[]): GameState {
  const ns = copyState(state);
  const player = ns.players[playerIndex];
  const tile = ns.lastDiscard!;

  // 从手牌移除combo中的两张牌
  const newHand = [...player.hand];
  for (const code of combo) {
    const idx = newHand.findIndex(t => t.code === code);
    if (idx >= 0) newHand.splice(idx, 1);
  }
  player.hand = newHand;

  // 找到combo中的Tile对象
  const comboTiles: Tile[] = combo.map(code => {
    const found = state.players[playerIndex].hand.find(t => t.code === code);
    return found ?? createTile(code);
  });

  const allTiles = [tile, ...comboTiles].sort((a, b) => a.code - b.code);
  player.melds.push({
    type: 'chi',
    tiles: allTiles,
    calledTile: tile,
    calledFrom: 3, // 上家
  });

  interruptFirstTurn(ns, player);

  ns.phase = 'meld_discard';
  ns.currentPlayerIndex = playerIndex;
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];
  ns.availableActions = [{ type: 'discard' }];

  ns.log.push(`${player.name}吃了${getTileShort(tile.code)}`);

  return ns;
}

// ─── 杠牌 ────────────────────────────────────────────────────

// 仅在无人抢杠后完成杠。三种杠共用翻宝牌、补王牌和一发失效逻辑。
function finishKan(ns: GameState, playerIndex: number): GameState {
  const player = ns.players[playerIndex];
  const used = 4 - ns.kanDrawsLeft;
  const kanDraw = drawFromDeadWall(ns.deadWall, used);
  if (!kanDraw || !ns.wall.length) throw new Error('没有可用的岭上牌');
  interruptFirstTurn(ns, player);
  refreshFuriten(player);
  ns.chankanTile = undefined;
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];
  const newDora = revealNewDora(ns.deadWall, ns.doraIndicators.length);
  if (newDora) ns.doraIndicators.push(newDora);
  ns.drawnTile = kanDraw.tile;
  ns.deadWall[13 - used] = ns.wall.pop()!;
  ns.kanDrawsLeft--;
  ns.isKanDraw = true;
  ns.phase = 'player_turn';
  ns.currentPlayerIndex = playerIndex;
  ns.availableActions = getAvailableActionsForTurn(ns, playerIndex);
  return ns;
}

export function applyAnkan(state: GameState, playerIndex: number, tileCode: TileCode): GameState {
  if (!canAnkan(state, playerIndex, tileCode)) return state;
  const ns = copyState(state);
  const player = ns.players[playerIndex];

  // 从手牌（+摸牌）中移除4张
  const allHand = [...player.hand, ...(ns.drawnTile ? [ns.drawnTile] : [])];
  const kanTiles = allHand.filter(t => t.code === tileCode);
  player.hand = allHand.filter(t => t.code !== tileCode);
  ns.drawnTile = undefined;

  player.melds.push({ type: 'ankan', tiles: kanTiles, calledFrom: 0 });

  ns.log.push(`${player.name}暗杠${getTileShort(tileCode)}`);

  return finishKan(ns, playerIndex);
}

export function applyMinkan(state: GameState, playerIndex: number, fromPlayerIndex: number): GameState {
  if (!state.wall.length || state.kanDrawsLeft <= 0 || state.players[playerIndex].isRiichi) return state;
  const ns = copyState(state);
  const player = ns.players[playerIndex];
  const tile = ns.lastDiscard!;

  // 从手牌移除3张
  let cnt = 0;
  const hand3: Tile[] = [];
  player.hand = player.hand.filter(t => {
    if (t.code === tile.code && cnt < 3) { cnt++; hand3.push(t); return false; }
    return true;
  });

  const relativeFrom = ((fromPlayerIndex - playerIndex + 4) % 4) as 1 | 2 | 3;
  player.melds.push({ type: 'minkan', tiles: [tile, ...hand3], calledTile: tile, calledFrom: relativeFrom });

  ns.log.push(`${player.name}明杠${getTileShort(tile.code)}`);

  return finishKan(ns, playerIndex);
}

export function applyKakan(state: GameState, playerIndex: number, tileCode: TileCode): GameState {
  if (state.players[playerIndex].isRiichi || state.phase !== 'player_turn' ||
      state.currentPlayerIndex !== playerIndex || !state.wall.length || state.kanDrawsLeft <= 0) return state;
  const ns = copyState(state);
  const player = ns.players[playerIndex];

  // 找到已有的碰
  const ponIdx = player.melds.findIndex(m => m.type === 'pon' && m.tiles[0].code === tileCode);
  if (ponIdx < 0) return state;

  // 从手牌（+摸牌）中找到该牌
  const allHand = [...player.hand, ...(ns.drawnTile ? [ns.drawnTile] : [])];
  const addTile = allHand.find(t => t.code === tileCode);
  if (!addTile) return state;

  player.hand = allHand.filter(t => t !== addTile);
  ns.drawnTile = undefined;

  player.melds[ponIdx] = {
    ...player.melds[ponIdx],
    type: 'kakan',
    tiles: [...player.melds[ponIdx].tiles, addTile],
  };

  // 槍槓：其他玩家能用这张牌荣和
  ns.chankanTile = addTile;
  ns.lastDiscard = addTile;
  ns.lastDiscardPlayer = playerIndex;

  // 检查槍槓
  let hasChankan = false;
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];

  for (let i = 0; i < 4; i++) {
    if (i === playerIndex) continue;
    const p = ns.players[i];
    const hand13i = p.hand.map(t => t.code);
    if (canWin([...hand13i, tileCode], p, ns.roundWind, 'ron', ns, playerIndex)) {
      ns.pendingActions[i] = [{ type: 'ron', tile: addTile }, { type: 'skip' }];
      ns.waitingForPlayers[i] = true;
      hasChankan = true;
    }
  }

  if (hasChankan) {
    ns.phase = 'discard_wait';
    return ns;
  }

  ns.log.push(`${player.name}加杠${getTileShort(tileCode)}`);

  return finishKan(ns, playerIndex);
}

// ─── 和牌 ────────────────────────────────────────────────────

export function applyWin(
  state: GameState,
  winnerIndex: number,
  winType: WinType,
  loserIndex?: number
): GameState {
  const ns = copyState(state);
  const winner = ns.players[winnerIndex];
  const hand13 = winner.hand.map(t => t.code);
  const winTile = winType === 'tsumo' ? ns.drawnTile : ns.lastDiscard;

  if (!winTile || (winType === 'ron' && loserIndex === undefined)) return state;
  const options = winOptions([...hand13, winTile.code], winner, ns.roundWind, winType, ns, loserIndex);
  if (!options.length) return state;

  // 统计宝牌/里宝牌（立直时翻里宝牌）
  const uraDoraIndicators = winner.isRiichi
    ? getUraDoraIndicators(ns.deadWall, ns.doraIndicators.length) : [];

  const tiles = [...winner.hand, winTile, ...winner.melds.flatMap(m => m.tiles)];
  const candidates = options.map(option => ({
    yakuList: option.yakuList,
    ...computeWinResult({
      hand13, winTile: winTile.code, melds: winner.melds, player: winner,
      roundWind: ns.roundWind, winType, loserIndex,
      dealerIndex: ns.players.findIndex(p => p.wind === 'east'),
      honba: ns.honba, riichiSticks: ns.riichiSticks,
      doraIndicators: ns.doraIndicators, uraDoraIndicators, ...option,
      allTiles: tiles.map(t => t.code), akaDora: tiles.filter(t => t.isAka).length,
    }),
  }));
  candidates.sort((a, b) => b.payments[winnerIndex] - a.payments[winnerIndex] || b.han - a.han || b.fu - a.fu);
  const { yakuList, han, fu, fuDetails, scoreInfo, payments,
    doraCount, indicatorDoraCount, akaDoraCount, uraDoraCount } = candidates[0];

  // 应用点数变化
  for (let i = 0; i < 4; i++) {
    ns.players[i].score += payments[i];
  }

  // 立直棒归和牌者（已在payments中）
  ns.riichiSticks = 0;

  const winResult: WinResult = {
    winType,
    winner: winnerIndex,
    loser: loserIndex,
    winTile,
    yaku: yakuList,
    han,
    fu,
    baseScore: scoreInfo.baseScore,
    payments,
    fuDetails,
    doraCount,
    indicatorDoraCount,
    akaDoraCount,
    uraDoraCount,
    doraIndicators: ns.doraIndicators,
    uraDoraIndicators,
    isMangan: scoreInfo.isMangan,
    scoreLabel: scoreInfo.scoreLabel,
  };

  ns.winResult = winResult;
  ns.phase = 'win';
  ns.availableActions = [];

  ns.log.push(`${winner.name}和牌！${scoreInfo.scoreLabel} ${yakuList.map(y => y.displayName).join('/')}`);

  return ns;
}

// ─── 流局 ────────────────────────────────────────────────────

function handleRyuukyoku(state: GameState): GameState {
  const ns = copyState(state);

  // 检查流局满贯（只打幺九字牌且全部都到了别人河里）
  // 简化：检查是否有人听牌
  const tenpaiPlayers: number[] = [];
  for (let i = 0; i < 4; i++) {
    const p = ns.players[i];
    const hand13 = p.hand.map(t => t.code);
    if (getTenpaiWaits(hand13, p.melds).length > 0) {
      tenpaiPlayers.push(i);
    }
  }

  const payments = [0, 0, 0, 0];
  const tenpaiCount = tenpaiPlayers.length;
  const notenCount = 4 - tenpaiCount;

  if (tenpaiCount > 0 && tenpaiCount < 4) {
    // 听牌者平分罚符（共3000点）
    const receive = 3000 / tenpaiCount;
    const pay = 3000 / notenCount;
    for (let i = 0; i < 4; i++) {
      if (tenpaiPlayers.includes(i)) {
        payments[i] = Math.round(receive);
      } else {
        payments[i] = -Math.round(pay);
      }
    }
  }

  for (let i = 0; i < 4; i++) {
    ns.players[i].score += payments[i];
  }

  ns.ryuukyokuResult = {
    type: 'exhaustive',
    tenpaiPlayers,
    payments,
  };

  ns.phase = 'ryuukyoku';

  ns.log.push(`荒牌流局！听牌：${tenpaiPlayers.map(i => ns.players[i].name).join('、') || '无'}`);

  return ns;
}

// ─── 下一局 ──────────────────────────────────────────────────

export function proceedToNextRound(state: GameState, random = Math.random): GameState {
  const ns = copyState(state);

  const currentDealerIndex = ns.players.findIndex(p => p.wind === 'east');
  const dealerWon = ns.winResult?.winner === currentDealerIndex;
  const dealerTenpai = ns.ryuukyokuResult?.tenpaiPlayers.includes(currentDealerIndex);

  let nextDealerIndex: number;
  let nextRound = ns.roundNumber;
  let nextRoundWind = ns.roundWind;

  const abortive = ns.ryuukyokuResult && ns.ryuukyokuResult.type !== 'exhaustive';
  if (dealerWon || dealerTenpai || abortive) {
    // 连庄
    nextDealerIndex = currentDealerIndex;
    ns.honba++;
  } else {
    // 轮庄
    nextDealerIndex = (currentDealerIndex + 1) % 4;
    ns.honba = ns.ryuukyokuResult ? ns.honba + 1 : 0;
    nextRound++;

    if (nextRound > 4) {
      nextRound = 1;
      nextRoundWind = nextRoundWind === 'east' ? 'south' : 'east';
    }

    // 游戏结束判断
    if (nextRoundWind === 'east' && nextRound === 1 && ns.roundWind === 'south') {
      // 南场打完，游戏结束
      ns.phase = 'game_over';
      return ns;
    }
  }

  ns.roundNumber = nextRound;
  ns.roundWind = nextRoundWind;

  return startNewRound(ns, nextDealerIndex, random);
}

// ─── 获取其他玩家的操作结果（用于处理碰/吃的优先级） ─────────

export interface ClaimResult {
  type: 'ron' | 'pon' | 'minkan' | 'chi' | 'skip';
  playerIndex: number;
  combo?: TileCode[];
}

/**
 * 处理所有等待响应完毕后的结果
 */
export function resolveAllClaims(state: GameState, claims: ClaimResult[]): GameState {
  const ns = copyState(state);

  // 优先级：荣和 > 碰/杠 > 吃
  // 两家荣和采用头跳，三家荣和流局。
  const ronClaims = claims.filter(c => c.type === 'ron');
  const ponClaims = claims.filter(c => c.type === 'pon' || c.type === 'minkan');
  const chiClaims = claims.filter(c => c.type === 'chi');

  // 声明牌被荣和时立直不成立，只退回本次预扣的供托。
  if (ronClaims.length && ns.lastDiscardPlayer !== undefined) {
    const from = ns.players[ns.lastDiscardPlayer];
    if (from.isRiichi && from.riichiTurn === ns.turnCount) {
      from.score += 1000;
      ns.riichiSticks--;
      from.isRiichi = false;
      from.isDoubleRiichi = false;
      from.ippatsuAvailable = false;
      from.riichiTurn = -1;
      from.riichiDiscardId = undefined;
    }
  }

  if (ronClaims.length >= 3) {
    // 三家和：中断
    ns.phase = 'ryuukyoku';
    ns.ryuukyokuResult = { type: 'sanchahou', tenpaiPlayers: [], payments: [0, 0, 0, 0] };
    return ns;
  }

  if (ronClaims.length > 0) {
    const from = ns.lastDiscardPlayer!;
    const distance = (c: ClaimResult) => (c.playerIndex - from + 4) % 4;
    const ronWinner = ronClaims.sort((a, b) => distance(a) - distance(b))[0];
    return applyWin(ns, ronWinner.playerIndex, 'ron', ns.lastDiscardPlayer);
  }

  markMissedWins(ns);
  if (ns.chankanTile) return finishKan(ns, ns.lastDiscardPlayer!);

  if (ponClaims.length > 0) {
    const claim = ponClaims[0];
    if (claim.type === 'minkan') {
      return applyMinkan(ns, claim.playerIndex, ns.lastDiscardPlayer!);
    }
    return applyPon(ns, claim.playerIndex, ns.lastDiscardPlayer!);
  }

  if (chiClaims.length > 0) {
    const claim = chiClaims[0];
    return applyChi(ns, claim.playerIndex, claim.combo ?? []);
  }

  // 全部跳过，下家摸牌
  return advanceToNextPlayer(ns, ns.lastDiscardPlayer ?? ns.currentPlayerIndex);
}
