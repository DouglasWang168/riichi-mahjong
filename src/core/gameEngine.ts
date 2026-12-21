// ============================================================
// 游戏状态机 & 核心游戏逻辑
// ============================================================
import type {
  GameState, PlayerState, Tile, TileCode,
  ActionOption, Wind, WinResult, WinType
} from '../types/mahjong';
import { createTile, getDoraFromIndicator, getTileShort, sortTiles } from './tiles';
import { createFullWall, shuffleWall, dealTiles, drawFromWall, drawFromDeadWall, revealNewDora, getUraDoraIndicators } from './wall';
import {
  calculateShanten, isWinningHand, getTenpaiWaits,
  getChiCombinations, canPon, canMinkan, getAnkanOptions, getKakanOptions
} from './handAnalyzer';
import { detectYaku } from './yakuDetector';
import { calculateFu, calculateScore, calculatePayments, setDealerIndex } from './scorer';

export const WINDS: Wind[] = ['east', 'south', 'west', 'north'];

// ─── 初始化 ──────────────────────────────────────────────────

export function createInitialState(): GameState {
  const players: PlayerState[] = [
    { id: 0, name: '玩家', isHuman: true, hand: [], melds: [], discards: [], score: 25000, wind: 'east', isRiichi: false, isDoubleRiichi: false, riichiTurn: -1, ippatsuAvailable: false, isFuriten: false, isTempFuriten: false, furitenTiles: [] },
    { id: 1, name: 'CPU-1（初级）', isHuman: false, difficulty: 'easy', hand: [], melds: [], discards: [], score: 25000, wind: 'south', isRiichi: false, isDoubleRiichi: false, riichiTurn: -1, ippatsuAvailable: false, isFuriten: false, isTempFuriten: false, furitenTiles: [] },
    { id: 2, name: 'CPU-2（中级）', isHuman: false, difficulty: 'medium', hand: [], melds: [], discards: [], score: 25000, wind: 'west', isRiichi: false, isDoubleRiichi: false, riichiTurn: -1, ippatsuAvailable: false, isFuriten: false, isTempFuriten: false, furitenTiles: [] },
    { id: 3, name: 'CPU-3（高级）', isHuman: false, difficulty: 'hard', hand: [], melds: [], discards: [], score: 25000, wind: 'north', isRiichi: false, isDoubleRiichi: false, riichiTurn: -1, ippatsuAvailable: false, isFuriten: false, isTempFuriten: false, furitenTiles: [] },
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

export function startNewGame(state: GameState, _difficulty: { easy: number; medium: number; hard: number }): GameState {
  const ns = structuredClone(state);

  // 重置玩家名称（根据难度）
  ns.players[1].name = `CPU-甲（${['', '初级', '中级', '高级'][1]}）`;
  ns.players[1].difficulty = 'easy';
  ns.players[2].name = 'CPU-乙（中级）';
  ns.players[2].difficulty = 'medium';
  ns.players[3].name = 'CPU-丙（高级）';
  ns.players[3].difficulty = 'hard';

  return startNewRound(ns, 0); // 东家从玩家0开始
}

export function startNewRound(state: GameState, dealerIndex: number): GameState {
  const ns = structuredClone(state);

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
    p.ippatsuAvailable = false;
    p.isFuriten = false;
    p.isTempFuriten = false;
    p.furitenTiles = [];
  }

  // 洗牌发牌
  const wall = shuffleWall(createFullWall());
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
  if (calculateShanten(codes, p.melds.length) !== 0) return [];
  const legal = new Set<TileCode>();
  for (const code of new Set(codes)) {
    const remaining = [...codes];
    remaining.splice(remaining.indexOf(code), 1);
    if (getTenpaiWaits(remaining, p.melds.length).some(wait =>
      !p.melds.some(m => m.tiles[0].code === wait))) legal.add(code);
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
  const before = getTenpaiWaits(hand, p.melds.length);
  const after = getTenpaiWaits(hand.filter(c => c !== code), p.melds.length + 1);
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

export function canWin(
  hand14Codes: TileCode[],
  player: PlayerState,
  roundWind: Wind,
  winType: WinType,
  state: GameState,
  _loserIndex?: number
): boolean {
  const winTile = hand14Codes[hand14Codes.length - 1];
  const hand13Codes = hand14Codes.slice(0, -1);

  if (!isWinningHand(hand13Codes, winTile, player.melds.length)) return false;

  // 振听检查（荣和时）
  if (winType === 'ron') {
    if (player.isFuriten || player.isTempFuriten) return false;
    if (player.furitenTiles.includes(winTile)) return false;
    if (player.isRiichi && player.furitenTiles.some(c =>
      getTenpaiWaits(hand13Codes, player.melds.length).includes(c)
    )) return false;
  }

  // 役种检查
  const isHaitei = state.wall.length === 0;
  const isFirstDraw = state.isFirstRound && winType === 'tsumo' && player.discards.length === 0;

  const yaku = detectYaku({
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

  return yaku.length > 0;
}

// ─── 打牌 ────────────────────────────────────────────────────

export function applyDiscard(state: GameState, playerIndex: number, tileId: string): GameState {
  if (state.currentPlayerIndex !== playerIndex ||
      (state.phase !== 'player_turn' && state.phase !== 'meld_discard')) return state;
  if (state.players[playerIndex].isRiichi && tileId !== state.drawnTile?.id) return state;
  return discard(state, playerIndex, tileId);
}

function discard(state: GameState, playerIndex: number, tileId: string): GameState {
  const ns = structuredClone(state);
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
  ns.isFirstRound = false;
  ns.isKanDraw = false;

  // 更新振听：把手牌里的等待牌检查（等待牌和自己打出的牌重合则振听）
  const hand13 = player.hand.map(t => t.code);
  const waits = getTenpaiWaits(hand13, player.melds.length);
  if (waits.includes(tile.code)) {
    player.furitenTiles.push(tile.code);
    player.isFuriten = true;
  }

  // 检查四风连打（第一巡所有人都打了同一种风牌）
  // 简化：如果4人都打出了同一种风牌则中断
  const firstDiscards = ns.players.map(p => p.discards[0]?.code);
  if (firstDiscards.every(c => c !== undefined && c >= 41 && c <= 44 && c === firstDiscards[0])) {
    ns.phase = 'ryuukyoku';
    ns.ryuukyokuResult = {
      type: 'suufuurenda',
      tenpaiPlayers: [],
      payments: [0, 0, 0, 0],
    };
    return ns;
  }

  // 重置一发状态（其他玩家打牌导致一发失效）
  for (let i = 0; i < 4; i++) {
    if (i !== playerIndex) {
      ns.players[i].ippatsuAvailable = false;
    }
  }

  // 检查其他玩家的操作（荣和/碰/杠/吃）
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];

  let hasRon = false;

  for (let i = 0; i < 4; i++) {
    if (i === playerIndex) continue;
    const p = ns.players[i];
    const hand13i = p.hand.map(t => t.code);
    const actions: ActionOption[] = [];

    // 荣和检查
    if (!p.isRiichi || getTenpaiWaits(hand13i, p.melds.length).includes(tile.code)) {
      if (canWin([...hand13i, tile.code], p, ns.roundWind, 'ron', ns, playerIndex)) {
        actions.push({ type: 'ron', tile });
        hasRon = true;
      }
    }

    // 只有非立直状态才能吃碰杠
    if (!p.isRiichi && !hasRon) {
      // 碰
      if (canPon(hand13i, tile.code)) {
        actions.push({ type: 'pon', tile });
      }

      // 明杠
      if (canMinkan(hand13i, tile.code)) {
        actions.push({ type: 'minkan', tile });
      }

      // 吃（只有上家可以吃）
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
    return advanceToNextPlayer(ns, playerIndex);
  }

  ns.log.push(`${player.name}打出${getTileShort(tile.code)}`);

  return ns;
}

// ─── 下家摸牌 ────────────────────────────────────────────────

export function advanceToNextPlayer(state: GameState, fromPlayerIndex: number): GameState {
  const ns = structuredClone(state);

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

  // 一发检查：立直后下一个自己的摸牌
  const nextPlayer = ns.players[nextIdx];
  if (nextPlayer.isRiichi && nextPlayer.ippatsuAvailable) {
    // 只要轮到自己摸牌就保持一发有效
    // 其他玩家副露时一发失效（在副露时处理）
  }

  ns.phase = 'player_turn';
  ns.availableActions = getAvailableActionsForTurn(ns, nextIdx);

  return ns;
}

// ─── 声明立直 ────────────────────────────────────────────────

export function applyRiichi(state: GameState, playerIndex: number, discardTileId: string): GameState {
  if (!getRiichiDiscards(state, playerIndex).some(t => t.id === discardTileId)) return state;
  const ns = structuredClone(state);
  const player = ns.players[playerIndex];

  // 扣立直棒
  player.score -= 1000;
  ns.riichiSticks++;

  // 标记立直状态
  player.isRiichi = true;
  player.isDoubleRiichi = ns.turnCount === 0;
  player.riichiTurn = ns.turnCount;
  player.ippatsuAvailable = true;

  ns.log.push(`${player.name}立直！`);

  // 打出立直声明牌
  return discard(ns, playerIndex, discardTileId);
}

// ─── 碰牌 ────────────────────────────────────────────────────

export function applyPon(state: GameState, playerIndex: number, fromPlayerIndex: number): GameState {
  const ns = structuredClone(state);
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

  // 一发失效
  for (const p of ns.players) p.ippatsuAvailable = false;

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
  const ns = structuredClone(state);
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

  // 一发失效
  for (const p of ns.players) p.ippatsuAvailable = false;

  ns.phase = 'meld_discard';
  ns.currentPlayerIndex = playerIndex;
  ns.pendingActions = [[], [], [], []];
  ns.waitingForPlayers = [false, false, false, false];
  ns.availableActions = [{ type: 'discard' }];

  ns.log.push(`${player.name}吃了${getTileShort(tile.code)}`);

  return ns;
}

// ─── 杠牌 ────────────────────────────────────────────────────

export function applyAnkan(state: GameState, playerIndex: number, tileCode: TileCode): GameState {
  if (!canAnkan(state, playerIndex, tileCode)) return state;
  const ns = structuredClone(state);
  const player = ns.players[playerIndex];

  // 从手牌（+摸牌）中移除4张
  const allHand = [...player.hand, ...(ns.drawnTile ? [ns.drawnTile] : [])];
  const kanTiles = allHand.filter(t => t.code === tileCode);
  player.hand = allHand.filter(t => t.code !== tileCode);
  ns.drawnTile = undefined;

  player.melds.push({ type: 'ankan', tiles: kanTiles, calledFrom: 0 });

  // 翻新宝牌
  const newDora = revealNewDora(ns.deadWall, ns.doraIndicators.length);
  if (newDora) ns.doraIndicators.push(newDora);

  // 岭上摸牌
  const kanDraw = drawFromDeadWall(ns.deadWall, 4 - ns.kanDrawsLeft);
  if (kanDraw) {
    ns.drawnTile = kanDraw.tile;
    ns.kanDrawsLeft--;
    ns.isKanDraw = true;
  }

  ns.phase = 'player_turn';
  ns.availableActions = getAvailableActionsForTurn(ns, playerIndex);
  ns.log.push(`${player.name}暗杠${getTileShort(tileCode)}`);

  return ns;
}

export function applyMinkan(state: GameState, playerIndex: number, fromPlayerIndex: number): GameState {
  const ns = structuredClone(state);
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

  // 翻新宝牌
  const newDora = revealNewDora(ns.deadWall, ns.doraIndicators.length);
  if (newDora) ns.doraIndicators.push(newDora);

  // 岭上摸牌
  const kanDraw = drawFromDeadWall(ns.deadWall, 4 - ns.kanDrawsLeft);
  if (kanDraw) {
    ns.drawnTile = kanDraw.tile;
    ns.kanDrawsLeft--;
    ns.isKanDraw = true;
  }

  // 一发失效
  for (const p of ns.players) p.ippatsuAvailable = false;

  ns.phase = 'player_turn';
  ns.currentPlayerIndex = playerIndex;
  ns.availableActions = getAvailableActionsForTurn(ns, playerIndex);
  ns.log.push(`${player.name}明杠${getTileShort(tile.code)}`);

  return ns;
}

export function applyKakan(state: GameState, playerIndex: number, tileCode: TileCode): GameState {
  if (state.players[playerIndex].isRiichi || state.phase !== 'player_turn' ||
      state.currentPlayerIndex !== playerIndex || !state.wall.length || state.kanDrawsLeft <= 0) return state;
  const ns = structuredClone(state);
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

  ns.chankanTile = undefined;

  // 翻新宝牌
  const newDora = revealNewDora(ns.deadWall, ns.doraIndicators.length);
  if (newDora) ns.doraIndicators.push(newDora);

  // 岭上摸牌
  const kanDraw = drawFromDeadWall(ns.deadWall, 4 - ns.kanDrawsLeft);
  if (kanDraw) {
    ns.drawnTile = kanDraw.tile;
    ns.kanDrawsLeft--;
    ns.isKanDraw = true;
  }

  ns.phase = 'player_turn';
  ns.availableActions = getAvailableActionsForTurn(ns, playerIndex);
  ns.log.push(`${player.name}加杠${getTileShort(tileCode)}`);

  return ns;
}

// ─── 和牌 ────────────────────────────────────────────────────

export function applyWin(
  state: GameState,
  winnerIndex: number,
  winType: WinType,
  loserIndex?: number
): GameState {
  const ns = structuredClone(state);
  const winner = ns.players[winnerIndex];
  const hand13 = winner.hand.map(t => t.code);
  const winTile = winType === 'tsumo' ? ns.drawnTile! : ns.lastDiscard!;

  const isFirstDraw = ns.isFirstRound && winType === 'tsumo' && winner.discards.length === 0;

  // 统计宝牌/里宝牌（立直时翻里宝牌）
  let uraDoraIndicators = ns.uraDoraIndicators;
  if (winner.isRiichi) {
    const riichiCount = ns.players.filter(p => p.isRiichi).length;
    uraDoraIndicators = getUraDoraIndicators(ns.deadWall, riichiCount);
  }

  // 检测役种
  const yakuList = detectYaku({
    hand13,
    winTile: winTile.code,
    melds: winner.melds,
    player: winner,
    roundWind: ns.roundWind,
    winType,
    isFirstDraw,
    isChankan: ns.chankanTile?.code === winTile.code,
    isHaitei: ns.wall.length === 0,
    isRinshan: ns.isKanDraw && winType === 'tsumo',
    turnCount: ns.turnCount,
  });

  // 计算宝牌
  const allTileCodes = [...hand13, winTile.code, ...winner.melds.flatMap(m => m.tiles.map(t => t.code))];
  const doraCodes = ns.doraIndicators.map(t => getDoraFromIndicator(t.code));
  const uraDoraCodes = uraDoraIndicators.map(t => getDoraFromIndicator(t.code));

  // 赤宝牌
  const allTiles = [...winner.hand, winTile, ...winner.melds.flatMap(m => m.tiles)];
  const akaDora = allTiles.filter(t => t.isAka).length;
  const doraCount = allTileCodes.filter(c => doraCodes.includes(c)).length + akaDora;
  const uraDoraCount = winner.isRiichi ? allTileCodes.filter(c => uraDoraCodes.includes(c)).length : 0;

  // 计算番符
  const fuResult = calculateFu(hand13, winTile.code, winner.melds, winner, ns.roundWind, winType, yakuList);
  const fu = fuResult.fu;

  let han = yakuList.reduce((s, y) => {
    if (y.isYakuman) return s + 13 * y.yakumanMultiplier;
    return s + y.han;
  }, 0) + doraCount + uraDoraCount;

  const isDealer = winner.wind === 'east';
  setDealerIndex(ns.players.findIndex(p => p.wind === 'east'));
  const scoreInfo = calculateScore(han, fu, isDealer);
  const payments = calculatePayments(scoreInfo, winType, winnerIndex, loserIndex, isDealer, ns.honba, ns.riichiSticks);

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
    doraCount,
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
  const ns = structuredClone(state);

  // 检查流局满贯（只打幺九字牌且全部都到了别人河里）
  // 简化：检查是否有人听牌
  const tenpaiPlayers: number[] = [];
  for (let i = 0; i < 4; i++) {
    const p = ns.players[i];
    const hand13 = p.hand.map(t => t.code);
    if (getTenpaiWaits(hand13, p.melds.length).length > 0) {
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
  ns.honba++; // 无论庄家是否听牌都加本场（简化规则，标准为庄家听牌才连庄）

  ns.log.push(`荒牌流局！听牌：${tenpaiPlayers.map(i => ns.players[i].name).join('、') || '无'}`);

  return ns;
}

// ─── 下一局 ──────────────────────────────────────────────────

export function proceedToNextRound(state: GameState): GameState {
  const ns = structuredClone(state);

  const currentDealerIndex = ns.players.findIndex(p => p.wind === 'east');
  const dealerWon = ns.winResult?.winner === currentDealerIndex;
  const dealerTenpai = ns.ryuukyokuResult?.tenpaiPlayers.includes(currentDealerIndex);

  let nextDealerIndex: number;
  let nextRound = ns.roundNumber;
  let nextRoundWind = ns.roundWind;

  if (dealerWon || (ns.ryuukyokuResult && dealerTenpai)) {
    // 连庄
    nextDealerIndex = currentDealerIndex;
    ns.honba++;
  } else {
    // 轮庄
    nextDealerIndex = (currentDealerIndex + 1) % 4;
    ns.honba = 0;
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

  return startNewRound(ns, nextDealerIndex);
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
  const ns = structuredClone(state);

  // 优先级：荣和 > 碰/杠 > 吃
  // 多人荣和：三家和（特殊规则，这里取第一个）
  const ronClaims = claims.filter(c => c.type === 'ron');
  const ponClaims = claims.filter(c => c.type === 'pon' || c.type === 'minkan');
  const chiClaims = claims.filter(c => c.type === 'chi');

  if (ronClaims.length >= 3) {
    // 三家和：中断
    ns.phase = 'ryuukyoku';
    ns.ryuukyokuResult = { type: 'sanchahou', tenpaiPlayers: [], payments: [0, 0, 0, 0] };
    return ns;
  }

  if (ronClaims.length > 0) {
    // 取第一个荣和（或最近上家的）
    const ronWinner = ronClaims[0];
    return applyWin(ns, ronWinner.playerIndex, 'ron', ns.lastDiscardPlayer);
  }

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
