// ============================================================
// 音效触发 Hook：监听游戏状态变化，播放对应音效
// ============================================================
import { useEffect, useRef } from 'react';
import type { GameState } from '../types/mahjong';
import { SFX } from '../audio/soundEngine';

interface PrevSnapshot {
  phase: GameState['phase'];
  drawnId: string | undefined;
  discardLens: number[];
  meldLens: number[];
  meldTypes: string[][];
  riichiFlags: boolean[];
}

function snapshot(state: GameState): PrevSnapshot {
  return {
    phase: state.phase,
    drawnId: state.drawnTile?.id,
    discardLens: state.players.map(p => p.discards.length),
    meldLens: state.players.map(p => p.melds.length),
    meldTypes: state.players.map(p => p.melds.map(m => m.type)),
    riichiFlags: state.players.map(p => p.isRiichi),
  };
}

export function useSoundEffects(state: GameState) {
  const firstRun = useRef(true);
  const prev = useRef<PrevSnapshot>(snapshot(state));

  useEffect(() => {
    // 跳过初次挂载，只更新快照
    if (firstRun.current) {
      firstRun.current = false;
      prev.current = snapshot(state);
      return;
    }

    const p = prev.current;
    let riichiPlayed = false;

    // ─ 阶段变化 ─
    if (state.phase !== p.phase) {
      if (state.phase === 'win') {
        const w = state.winResult;
        if (w?.winType === 'tsumo') SFX.tsumo();
        else SFX.ron();
        prev.current = snapshot(state);
        return; // 和牌时不再触发其他音效
      }
      if (state.phase === 'ryuukyoku') {
        SFX.ryuukyoku();
        prev.current = snapshot(state);
        return;
      }
    }

    // ─ 立直 ─（优先，因为立直同时包含一次打牌）
    state.players.forEach((pl, i) => {
      if (pl.isRiichi && !p.riichiFlags[i]) {
        SFX.riichi();
        riichiPlayed = true;
      }
    });

    // ─ 副露 ─
    state.players.forEach((pl, i) => {
      if (pl.melds.length > p.meldLens[i]) {
        const newMeld = pl.melds[pl.melds.length - 1];
        if (newMeld.type === 'pon') SFX.pon();
        else if (newMeld.type === 'chi') SFX.chi();
        else SFX.kan();
      }
    });

    // ─ 打牌 ─（立直时已含打牌声，不重复）
    if (!riichiPlayed) {
      const totalDiscards = state.players.reduce((s, pl) => s + pl.discards.length, 0);
      const prevTotal = p.discardLens.reduce((s, n) => s + n, 0);
      if (totalDiscards > prevTotal) SFX.discard();
    }

    // ─ 摸牌 ─
    if (state.drawnTile?.id && state.drawnTile.id !== p.drawnId) {
      SFX.draw();
    }

    prev.current = snapshot(state);
  }, [state]);
}
