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

    // A human response resolves every seat together. Never race it with a CPU timer.
    if (phase === 'discard_wait' && !state.waitingForPlayers[0]) {
      const timer = window.setTimeout(() => {
        if (get().state !== state) return;
        updateState(resolveAllClaims(state, collectAllClaims(state)));
      }, CLAIM_WAIT_MS);
      set(s => ({ cpuTimers: [...s.cpuTimers, timer] }));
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

    const debug = import.meta.env?.DEV && new URLSearchParams(window.location.search).has('aiDebug');
    const decision = decideCPUTurn(state, playerIndex, debug ? ({ strategy, candidates }) => {
      console.debug(state.players[playerIndex].name, strategy, '剩余牌数', state.wall.length);
      console.table(candidates.map(c => ({
        牌: c.tile.code, 向听: c.shanten, 进张: c.outs, 二次进张: c.second,
        估计打点: c.points, 危险度: c.risk, 综合评分: c.score,
      })));
    } : undefined);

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

  function respond(type: ClaimResult['type'], combo?: TileCode[]) {
    const { state } = get();
    if (state.phase !== 'discard_wait' || !state.waitingForPlayers[0]) return;
    const action = state.pendingActions[0].find(a => a.type === type);
    if (!action) return;
    if (type === 'chi' && !action.chiCombos?.some(pair =>
      combo?.length === 2 && combo[0] === pair[0] && combo[1] === pair[1])) return;

    const claims: ClaimResult[] = [{ type, playerIndex: 0, combo }, ...collectAllClaims(state)];
    updateState(resolveAllClaims(state, claims));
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

    playerRon() { respond('ron'); },

    playerRiichi(tileId: string) {
      const { state } = get();
      if (state.currentPlayerIndex !== 0) return;

      const newState = applyRiichi(state, 0, tileId);
      updateState(newState);
    },

    playerChi(combo: TileCode[]) { respond('chi', combo); },
    playerPon() { respond('pon'); },
    playerMinkan() { respond('minkan'); },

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

    playerSkip() { respond('skip'); },
  };
});
