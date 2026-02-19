// ============================================================
// Zustand 状态管理 & 游戏流程控制
// ============================================================
import { create } from 'zustand';
import type { GameState, TileCode } from '../types/mahjong';
import {
  createInitialState, startNewRound, applyDiscard, applyRiichi, applyWin,
  applyAnkan, applyKakan,
  resolveAllClaims, proceedToNextRound
} from '../core/gameEngine';
import { decideCPUTurn, decideCPUClaim } from '../ai/cpuPlayer';
import type { ClaimResult } from '../core/gameEngine';

interface GameStore {
  state: GameState;
  cpuTimers: number[];

  // 游戏控制
  startGame: (difficulty: 'easy' | 'medium' | 'hard') => void;
  restartGame: () => void;
  nextRound: () => void;

  // 玩家操作
  playerDiscard: (tileId: string) => void;
  playerTsumo: () => void;
  playerRon: () => void;
  playerRiichi: (tileId: string) => void;
  playerChi: (combo: TileCode[]) => void;
  playerPon: () => void;
  playerMinkan: () => void;
  playerAnkan: (tileCode: TileCode) => void;
  playerKakan: (tileCode: TileCode) => void;
  playerSkip: () => void;
}

const CPU_DELAY_MS = 1200;
const CLAIM_WAIT_MS = 800;

export const useGameStore = create<GameStore>((set, get) => {
  // ─── 内部辅助 ──────────────────────────────────────────────

  function updateState(newState: GameState) {
    set({ state: newState });
    // 触发CPU自动行动
    scheduleNextAction(newState);
  }

  function scheduleNextAction(state: GameState) {
    const { phase, currentPlayerIndex, players } = state;

    if (phase === 'player_turn') {
      const player = players[currentPlayerIndex];
      if (!player.isHuman) {
        const timer = window.setTimeout(() => {
          doCPUTurn(currentPlayerIndex);
        }, CPU_DELAY_MS);
        set(s => ({ cpuTimers: [...s.cpuTimers, timer] }));
      }
    }

    if (phase === 'discard_wait') {
      // 收集CPU的响应
      const pendingPlayers = state.waitingForPlayers
        .map((w, i) => (w && !players[i].isHuman ? i : -1))
        .filter(i => i >= 0);

      if (pendingPlayers.length > 0) {
        const timer = window.setTimeout(() => {
          collectCPUClaims(state, pendingPlayers);
        }, CLAIM_WAIT_MS);
        set(s => ({ cpuTimers: [...s.cpuTimers, timer] }));
      } else if (!state.waitingForPlayers[0]) {
        // 玩家0不需要响应，自动处理其他CPU的响应
        const timer = window.setTimeout(() => {
          collectAllCPUClaims(state);
        }, CLAIM_WAIT_MS);
        set(s => ({ cpuTimers: [...s.cpuTimers, timer] }));
      }
    }

    if (phase === 'meld_discard') {
      const player = players[currentPlayerIndex];
      if (!player.isHuman) {
        const timer = window.setTimeout(() => {
          doCPUTurn(currentPlayerIndex);
        }, CPU_DELAY_MS);
        set(s => ({ cpuTimers: [...s.cpuTimers, timer] }));
      }
    }
  }

  function doCPUTurn(playerIndex: number) {
    const { state } = get();
    if (state.phase !== 'player_turn' && state.phase !== 'meld_discard') return;
    if (state.currentPlayerIndex !== playerIndex) return;
    if (state.players[playerIndex].isHuman) return;

    const decision = decideCPUTurn(state, playerIndex);

    let newState = state;
    switch (decision.action) {
      case 'tsumo':
        newState = applyWin(state, playerIndex, 'tsumo');
        break;
      case 'riichi':
        if (decision.tileId) newState = applyRiichi(state, playerIndex, decision.tileId);
        break;
      case 'ankan':
        if (decision.tileCode !== undefined) newState = applyAnkan(state, playerIndex, decision.tileCode);
        break;
      case 'kakan':
        if (decision.tileCode !== undefined) newState = applyKakan(state, playerIndex, decision.tileCode);
        break;
      case 'discard':
      default:
        if (decision.tileId) newState = applyDiscard(state, playerIndex, decision.tileId);
        break;
    }

    updateState(newState);
  }

  function collectCPUClaims(_state: GameState, cpuPlayerIndices: number[]) {
    const currentState = get().state;
    if (currentState.phase !== 'discard_wait') return;

    const claims: ClaimResult[] = [];
    const discardCode = currentState.lastDiscard?.code;
    const fromPlayer = currentState.lastDiscardPlayer;

    if (discardCode === undefined || fromPlayer === undefined) return;

    for (const idx of cpuPlayerIndices) {
      if (!currentState.waitingForPlayers[idx]) continue;
      const claim = decideCPUClaim(currentState, idx, discardCode, fromPlayer);
      claims.push(claim);
    }

    // 如果玩家0也需要响应，等待玩家输入（不自动处理）
    if (currentState.waitingForPlayers[0]) {
      // 存储CPU的claims，等玩家决定后合并
      // 简化：直接处理所有CPU的claims，玩家的响应通过playerRon等函数处理
      // 当玩家选择后再merge
    } else {
      // 玩家0不在等待列表，直接处理
      const allClaims = collectAllClaims(currentState);
      const newState = resolveAllClaims(currentState, allClaims);
      updateState(newState);
    }
  }

  function collectAllCPUClaims(_state: GameState) {
    const currentState = get().state;
    if (currentState.phase !== 'discard_wait') return;

    const claims = collectAllClaims(currentState);
    const newState = resolveAllClaims(currentState, claims);
    updateState(newState);
  }

  function collectAllClaims(state: GameState): ClaimResult[] {
    const claims: ClaimResult[] = [];
    const discardCode = state.lastDiscard?.code;
    const fromPlayer = state.lastDiscardPlayer;

    if (discardCode === undefined || fromPlayer === undefined) return claims;

    for (let i = 1; i < 4; i++) {
      if (!state.waitingForPlayers[i]) continue;
      if (state.players[i].isHuman) continue;
      const claim = decideCPUClaim(state, i, discardCode, fromPlayer);
      claims.push(claim);
    }

    return claims;
  }

  // ─── 公开方法 ─────────────────────────────────────────────

  return {
    state: createInitialState(),
    cpuTimers: [],

    startGame(difficulty: 'easy' | 'medium' | 'hard') {
      const initial = createInitialState();
      const diffLabel = { easy: '初级', medium: '中级', hard: '高级' }[difficulty];
      // 三个 CPU 设为相同难度
      initial.players[1].difficulty = difficulty;
      initial.players[1].name = `CPU-甲（${diffLabel}）`;
      initial.players[2].difficulty = difficulty;
      initial.players[2].name = `CPU-乙（${diffLabel}）`;
      initial.players[3].difficulty = difficulty;
      initial.players[3].name = `CPU-丙（${diffLabel}）`;
      const gameState = startNewRound(initial, 0);
      set({ state: gameState, cpuTimers: [] });
      scheduleNextAction(gameState);
    },

    restartGame() {
      const { cpuTimers } = get();
      cpuTimers.forEach(t => clearTimeout(t));
      const initial = createInitialState();
      const gameState = startNewRound(initial, 0);
      set({ state: gameState, cpuTimers: [] });
      scheduleNextAction(gameState);
    },

    nextRound() {
      const { state } = get();
      const newState = proceedToNextRound(state);
      set({ state: newState });
      scheduleNextAction(newState);
    },

    playerDiscard(tileId: string) {
      const { state } = get();
      if (state.phase !== 'player_turn' && state.phase !== 'meld_discard') return;
      if (state.currentPlayerIndex !== 0) return;

      const newState = applyDiscard(state, 0, tileId);
      updateState(newState);
    },

    playerTsumo() {
      const { state } = get();
      if (state.currentPlayerIndex !== 0) return;

      const newState = applyWin(state, 0, 'tsumo');
      updateState(newState);
    },

    playerRon() {
      const { state } = get();
      if (!state.waitingForPlayers[0]) return;

      const fromPlayer = state.lastDiscardPlayer!;
      const newState = applyWin(state, 0, 'ron', fromPlayer);
      updateState(newState);
    },

    playerRiichi(tileId: string) {
      const { state } = get();
      if (state.currentPlayerIndex !== 0) return;

      const newState = applyRiichi(state, 0, tileId);
      updateState(newState);
    },

    playerChi(combo: TileCode[]) {
      const { state } = get();
      if (!state.waitingForPlayers[0]) return;

      // CPU的claims先收集（skip所有）
      const cpuClaims: ClaimResult[] = [];
      for (let i = 1; i < 4; i++) {
        if (state.waitingForPlayers[i]) {
          cpuClaims.push({ type: 'skip', playerIndex: i });
        }
      }
      const playerClaim: ClaimResult = { type: 'chi', playerIndex: 0, combo };
      const allClaims = [playerClaim, ...cpuClaims];
      const newState = resolveAllClaims(state, allClaims);
      updateState(newState);
    },

    playerPon() {
      const { state } = get();
      if (!state.waitingForPlayers[0]) return;

      const cpuClaims: ClaimResult[] = [];
      for (let i = 1; i < 4; i++) {
        if (state.waitingForPlayers[i]) {
          cpuClaims.push({ type: 'skip', playerIndex: i });
        }
      }
      const playerClaim: ClaimResult = { type: 'pon', playerIndex: 0 };
      const allClaims = [playerClaim, ...cpuClaims];
      const newState = resolveAllClaims(state, allClaims);
      updateState(newState);
    },

    playerMinkan() {
      const { state } = get();
      if (!state.waitingForPlayers[0]) return;

      const cpuClaims: ClaimResult[] = [];
      for (let i = 1; i < 4; i++) {
        if (state.waitingForPlayers[i]) {
          cpuClaims.push({ type: 'skip', playerIndex: i });
        }
      }
      const playerClaim: ClaimResult = { type: 'minkan', playerIndex: 0 };
      const allClaims = [playerClaim, ...cpuClaims];
      const newState = resolveAllClaims(state, allClaims);
      updateState(newState);
    },

    playerAnkan(tileCode: TileCode) {
      const { state } = get();
      if (state.currentPlayerIndex !== 0) return;

      const newState = applyAnkan(state, 0, tileCode);
      updateState(newState);
    },

    playerKakan(tileCode: TileCode) {
      const { state } = get();
      if (state.currentPlayerIndex !== 0) return;

      const newState = applyKakan(state, 0, tileCode);
      updateState(newState);
    },

    playerSkip() {
      const { state } = get();
      if (!state.waitingForPlayers[0]) return;

      // 玩家跳过，其他CPU可能已经处理
      const cpuClaims = collectAllClaims(state);
      const playerSkip: ClaimResult = { type: 'skip', playerIndex: 0 };

      // 设置临时振听
      const newStateBase = {
        ...state,
        players: state.players.map((p, i) => {
          if (i !== 0) return p;
          const discardCode = state.lastDiscard?.code;
          if (!discardCode) return p;
          // 如果跳过的是自己可以荣和的牌，设置临时振听
          return { ...p, isTempFuriten: true };
        }),
      } as GameState;

      const allClaims = [playerSkip, ...cpuClaims];
      const newState = resolveAllClaims(newStateBase, allClaims);
      updateState(newState);
    },
  };
});
