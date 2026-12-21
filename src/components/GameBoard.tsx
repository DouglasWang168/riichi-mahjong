// ============================================================
// 主棋盘布局
// ============================================================
import React, { useState, useMemo } from 'react';
import { useGameStore } from '../store/gameStore';
import DiscardArea from './DiscardArea';
import { claimedDiscards } from '../core/river';
import TileComp from './TileComp';
import type { Tile } from '../types/mahjong';
import ActionPanel from './ActionPanel';
import InfoPanel from './InfoPanel';
import WinDialog from './WinDialog';
import MeldComp from './MeldComp';
import { useSoundEffects } from '../hooks/useSoundEffects';
import { resumeAudio } from '../audio/soundEngine';
import { getDiscardAdvice, tileName } from '../core/discardAdvisor';
import DiscardHint from './DiscardHint';

const WIND_CN: Record<string, string> = { east: '东', south: '南', west: '西', north: '北' };

const GameBoard: React.FC = () => {
  const { state, playerDiscard, playerTsumo, playerRon, playerRiichi,
    playerChi, playerPon, playerMinkan, playerAnkan, playerKakan,
    playerSkip, nextRound, restartGame, doubleClickDiscard } = useGameStore();

  const [riichiMode, setRiichiMode] = useState(false);
  const [selectedTileId, setSelectedTileId] = useState<string | undefined>();

  // 音效
  useSoundEffects(state);

  const { players, phase, currentPlayerIndex } = state;

  const p0 = players[0];
  const p1 = players[1];
  const p2 = players[2];
  const p3 = players[3];

  const isP0Turn = phase === 'player_turn' && currentPlayerIndex === 0;
  const isP0MeldDiscard = phase === 'meld_discard' && currentPlayerIndex === 0;
  const lastDiscardId = state.lastDiscard?.id;
  const claimed = claimedDiscards(players);

  const advice = useMemo(() => getDiscardAdvice(state), [state]);
  const hintId = advice?.pick.tile.id;
  const logRef = React.useRef<HTMLDivElement>(null);
  const followLog = React.useRef(true);
  React.useLayoutEffect(() => {
    const log = logRef.current;
    if (log && (followLog.current || state.log.length <= 1)) log.scrollTop = log.scrollHeight;
  }, [state.log.length]);

  const handleTileClick = (tileId: string) => {
    if (!isP0Turn && !isP0MeldDiscard) return;
    if (p0.isRiichi && tileId !== state.drawnTile?.id) return;
    resumeAudio(); // 保证 AudioContext 激活
    setSelectedTileId(prev => (!doubleClickDiscard || riichiMode) && prev === tileId ? undefined : tileId);
  };

  const handleDiscard = (tileId: string) => {
    resumeAudio();
    playerDiscard(tileId);
    setSelectedTileId(undefined);
  };

  const handleRiichi = (tileId: string) => {
    resumeAudio();
    playerRiichi(tileId);
    setSelectedTileId(undefined);
  };

  const handTile = (tile: Tile, drawn = false) => {
    const isHint = tile.id === hintId;
    const selected = tile.id === selectedTileId;
    const enabled = (isP0Turn || isP0MeldDiscard) && (!p0.isRiichi || drawn);
    return (
      <button key={tile.id} type="button" className="tile-wrapper"
        aria-label={tileName(tile)} aria-pressed={selected} disabled={!enabled}
        onClick={() => handleTileClick(tile.id)}
        onDoubleClick={() => {
          if (enabled && selected && doubleClickDiscard && !riichiMode) handleDiscard(tile.id);
        }}>
        {isHint && <span className="tile-hint-badge">荐</span>}
        <TileComp tile={tile} selected={selected}
          className={[drawn && 'tile-drawn', enabled && 'tile-clickable', tile.isAka && 'tile-aka',
            isHint && 'tile-hint'].filter(Boolean).join(' ')} />
      </button>
    );
  };

  return (
    <div className="game-board">
      {/* ─── 顶部：对面CPU（玩家2）手牌区 ─── */}
      <div className="board-top">
        <div className="cpu-info cpu-top">
          <span className="cpu-wind">{WIND_CN[p2.wind]}</span>
          <span className="cpu-name">{p2.name}</span>
          <span className="cpu-score">{p2.score.toLocaleString()}</span>
          {p2.isRiichi && <span className="badge-riichi">立直</span>}
        </div>
        <div className="cpu-hand cpu-hand-top">
          {Array.from({ length: p2.hand.length + (currentPlayerIndex === 2 && state.drawnTile ? 1 : 0) }).map((_, i) => (
            <div key={i} className="tile tile-back tile-small">
              <div className="tile-back-inner" />
            </div>
          ))}
        </div>
      </div>

      {/* ─── 中间行 ─── */}
      <div className="board-middle">
        {/* 左侧CPU（玩家3，上家）仅手牌 */}
        <div className="board-left">
          <div className="cpu-hand cpu-hand-left">
            {Array.from({ length: p3.hand.length + (currentPlayerIndex === 3 && state.drawnTile ? 1 : 0) }).map((_, i) => (
              <div key={i} className="tile tile-back tile-small tile-vertical">
                <div className="tile-back-inner" />
              </div>
            ))}
          </div>
        </div>

        {/* ─── 中央：四家河 + 副露 + 信息面板 ─── */}
        <div className="board-center">
          {/* CPU2（对面）区 */}
          <div className="center-row-top">
            <DiscardArea player={p2} claimed={claimed} position="top" lastDiscardId={lastDiscardId} />
            {p2.melds.length > 0 && (
              <div className="zone-melds">
                {p2.melds.map((m, i) => <MeldComp key={i} meld={m} ownerWind={p2.wind} small />)}
              </div>
            )}
          </div>

          {/* 中间行：CPU3区 | 信息面板 | CPU1区 */}
          <div className="river-row-middle">
            <div className="center-col-side">
              {/* CPU3（上家）名称放在河区顶部 */}
              <div className="side-cpu-info">
                <span className="cpu-wind">{WIND_CN[p3.wind]}</span>
                <span className="side-cpu-name">{p3.name}</span><span className="mobile-count">手牌 {p3.hand.length + Number(!!state.drawnTile && currentPlayerIndex===3)}</span>
                <span className="cpu-score">{p3.score.toLocaleString()}</span>
                {p3.isRiichi && <span className="badge-riichi">立直</span>}
              </div>
              <DiscardArea player={p3} claimed={claimed} position="left" lastDiscardId={lastDiscardId} />
              {p3.melds.length > 0 && (
                <div className="zone-melds">
                  {p3.melds.map((m, i) => <MeldComp key={i} meld={m} ownerWind={p3.wind} small />)}
                </div>
              )}
            </div>

            <div className="river-info-center">
              <InfoPanel gameState={state} />
              <div className="turn-indicator">
                {(phase === 'player_turn' || phase === 'meld_discard' || phase === 'discard_wait')
                  ? `${players[currentPlayerIndex]?.name ?? ''} 的回合`
                  : ''}
              </div>
            </div>

            <div className="center-col-side">
              {/* CPU1（下家）名称放在河区顶部 */}
              <div className="side-cpu-info">
                <span className="cpu-wind">{WIND_CN[p1.wind]}</span>
                <span className="side-cpu-name">{p1.name}</span><span className="mobile-count">手牌 {p1.hand.length + Number(!!state.drawnTile && currentPlayerIndex===1)}</span>
                <span className="cpu-score">{p1.score.toLocaleString()}</span>
                {p1.isRiichi && <span className="badge-riichi">立直</span>}
              </div>
              {p1.melds.length > 0 && (
                <div className="zone-melds">
                  {p1.melds.map((m, i) => <MeldComp key={i} meld={m} ownerWind={p1.wind} small />)}
                </div>
              )}
              <DiscardArea player={p1} claimed={claimed} position="right" lastDiscardId={lastDiscardId} />
            </div>
          </div>

          {/* 玩家（自己）区 */}
          <div className="center-row-bottom">
            <DiscardArea player={p0} claimed={claimed} position="bottom" lastDiscardId={lastDiscardId} />
            {p0.melds.length > 0 && (
              <div className="zone-melds">
                {p0.melds.map((m, i) => <MeldComp key={i} meld={m} ownerWind={p0.wind} small />)}
              </div>
            )}
          </div>
        </div>

        {/* 右侧CPU（玩家1，下家）仅手牌 */}
        <div className="board-right">
          <div className="cpu-hand cpu-hand-right">
            {Array.from({ length: p1.hand.length + (currentPlayerIndex === 1 && state.drawnTile ? 1 : 0) }).map((_, i) => (
              <div key={i} className="tile tile-back tile-small tile-vertical">
                <div className="tile-back-inner" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── 底部：玩家手牌 + 操作 ─── */}
      <div className="board-bottom">
        <div className="hint-slot">{advice && <DiscardHint advice={advice} />}</div>

        {/* 玩家手牌 */}
        <div className="player-hand-area">
          <div className="player-hand-tiles">
            {p0.hand.map(tile=>handTile(tile))}
          </div>
          {state.drawnTile && currentPlayerIndex === 0 && (
            <div className="drawn-tile-separator">{handTile(state.drawnTile, true)}</div>
          )}
        </div>

        {/* 玩家信息 */}
        <div className="player-status">
          <span className="player-wind-badge">{WIND_CN[p0.wind]}</span>
          <span className="player-own-name">{p0.name}</span>
          <span className="player-own-score">{p0.score.toLocaleString()}点</span>
          {p0.isRiichi && <span className="badge-riichi">立直中</span>}
        </div>

        {/* 操作按钮 */}
        <ActionPanel
          riichiMode={riichiMode}
          setRiichiMode={setRiichiMode}
          gameState={state}
          onDiscard={handleDiscard}
          onTsumo={playerTsumo}
          onRon={playerRon}
          onRiichi={handleRiichi}
          onChi={playerChi}
          onPon={playerPon}
          onMinkan={playerMinkan}
          onAnkan={playerAnkan}
          onKakan={playerKakan}
          onSkip={playerSkip}
          selectedTileId={selectedTileId}
        />

        <div className="game-log" role="log" aria-label="对局记录" tabIndex={0} ref={logRef}
          onScroll={e=>{
            const el=e.currentTarget;
            followLog.current=el.scrollHeight-el.scrollTop-el.clientHeight<4;
          }}>
          {state.log.map((msg, i) => (
            <div key={i} className="log-entry">{msg}</div>
          ))}
        </div>
      </div>

      {/* 和牌/流局弹窗 */}
      {(phase === 'win' || phase === 'ryuukyoku' || phase === 'game_over') && (
        <WinDialog
          gameState={state}
          onNextRound={() => { setSelectedTileId(undefined); nextRound(); }}
          onRestart={() => { setSelectedTileId(undefined); restartGame(); }}
        />
      )}
    </div>
  );
};

export default GameBoard;
