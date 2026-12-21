// ============================================================
// 主棋盘布局
// ============================================================
import React, { useState, useMemo } from 'react';
import { useGameStore } from '../store/gameStore';
import DiscardArea from './DiscardArea';
import ActionPanel from './ActionPanel';
import InfoPanel from './InfoPanel';
import WinDialog from './WinDialog';
import MeldComp from './MeldComp';
import { useSoundEffects } from '../hooks/useSoundEffects';
import { resumeAudio } from '../audio/soundEngine';
import { getBestDiscard, collectSeenCodes } from '../core/discardAdvisor';
import { getTileShort } from '../core/tiles';

const WIND_CN: Record<string, string> = { east: '东', south: '南', west: '西', north: '北' };

const GameBoard: React.FC = () => {
  const { state, playerDiscard, playerTsumo, playerRon, playerRiichi,
    playerChi, playerPon, playerMinkan, playerAnkan, playerKakan,
    playerSkip, nextRound, restartGame } = useGameStore();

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
  const canHint = (isP0Turn || isP0MeldDiscard) && !p0.isRiichi;

  const lastDiscardId = state.lastDiscard?.id;

  // ─── 打牌建议（useMemo 避免每帧重算）─────────────────────
  const discardAdvice = useMemo(() => {
    if (!canHint) return null;
    const handCodes = [
      ...p0.hand.map(t => t.code),
      ...(state.drawnTile && currentPlayerIndex === 0 ? [state.drawnTile.code] : []),
    ];
    if (handCodes.length === 0) return null;
    const seen = collectSeenCodes(state);
    return getBestDiscard(handCodes, p0.melds, seen);
  }, [canHint, p0.hand, p0.melds, state.drawnTile, currentPlayerIndex, state]);

  const hintCode = discardAdvice?.bestCode;

  const handleTileClick = (tileId: string) => {
    if (!isP0Turn && !isP0MeldDiscard) return;
    if (p0.isRiichi && tileId !== state.drawnTile?.id) return;
    resumeAudio(); // 保证 AudioContext 激活
    setSelectedTileId(prev => prev === tileId ? undefined : tileId);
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
            <DiscardArea discards={p2.discards} position="top" lastDiscardId={lastDiscardId} />
            {p2.melds.length > 0 && (
              <div className="zone-melds">
                {p2.melds.map((m, i) => <MeldComp key={i} meld={m} small />)}
              </div>
            )}
          </div>

          {/* 中间行：CPU3区 | 信息面板 | CPU1区 */}
          <div className="river-row-middle">
            <div className="center-col-side">
              {/* CPU3（上家）名称放在河区顶部 */}
              <div className="side-cpu-info">
                <span className="cpu-wind">{WIND_CN[p3.wind]}</span>
                <span className="side-cpu-name">{p3.name}</span>
                <span className="cpu-score">{p3.score.toLocaleString()}</span>
                {p3.isRiichi && <span className="badge-riichi">立直</span>}
              </div>
              <DiscardArea discards={p3.discards} position="left" lastDiscardId={lastDiscardId} />
              {p3.melds.length > 0 && (
                <div className="zone-melds">
                  {p3.melds.map((m, i) => <MeldComp key={i} meld={m} small />)}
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
                <span className="side-cpu-name">{p1.name}</span>
                <span className="cpu-score">{p1.score.toLocaleString()}</span>
                {p1.isRiichi && <span className="badge-riichi">立直</span>}
              </div>
              {p1.melds.length > 0 && (
                <div className="zone-melds">
                  {p1.melds.map((m, i) => <MeldComp key={i} meld={m} small />)}
                </div>
              )}
              <DiscardArea discards={p1.discards} position="right" lastDiscardId={lastDiscardId} />
            </div>
          </div>

          {/* 玩家（自己）区 */}
          <div className="center-row-bottom">
            <DiscardArea discards={p0.discards} position="bottom" lastDiscardId={lastDiscardId} />
            {p0.melds.length > 0 && (
              <div className="zone-melds">
                {p0.melds.map((m, i) => <MeldComp key={i} meld={m} small />)}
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
        {/* 打牌建议提示栏 */}
        {discardAdvice && (
          <div className="discard-hint-bar">
            💡 建议打出：
            <span className="hint-tile-name">{getTileShort(discardAdvice.bestCode)}</span>
            {discardAdvice.shanten <= 0
              ? <span className="hint-tenpai"> · 听牌 · 剩余有效牌 <b>{discardAdvice.usefulLeft}</b> 张</span>
              : <span className="hint-normal"> · 向听数 <b>{discardAdvice.shanten}</b> · 改良牌 <b>{discardAdvice.usefulLeft}</b> 张</span>
            }
          </div>
        )}

        {/* 玩家手牌 */}
        <div className="player-hand-area">
          <div className="player-hand-tiles">
            {(() => {
              // 只高亮第一张匹配推荐 code 的牌
              let hintShown = false;
              return p0.hand.map(tile => {
                const isHint = canHint && !hintShown && tile.code === hintCode;
                if (isHint) hintShown = true;
                return (
                  <div
                    key={tile.id}
                    className={`tile-wrapper ${selectedTileId === tile.id ? 'tile-wrapper-selected' : ''} ${isHint ? 'tile-wrapper-hint' : ''}`}
                    onClick={() => handleTileClick(tile.id)}
                  >
                    {isHint && <span className="tile-hint-badge">荐</span>}
                    <div className={`tile ${selectedTileId === tile.id ? 'tile-selected' : ''} ${!p0.isRiichi && (isP0Turn || isP0MeldDiscard) ? 'tile-clickable' : ''} ${tile.isAka ? 'tile-aka' : ''} ${isHint ? 'tile-hint' : ''}`}>
                      {renderTileContent(tile.code, tile.isAka)}
                    </div>
                  </div>
                );
              });
            })()}
          </div>

          {/* 摸牌（单独显示） */}
          {state.drawnTile && currentPlayerIndex === 0 && (() => {
            const tile = state.drawnTile!;
            // 如果手牌中没找到推荐code，看摸牌是否匹配
            const handHasHint = p0.hand.some(t => t.code === hintCode);
            const isHint = canHint && !handHasHint && tile.code === hintCode;
            return (
              <div className="drawn-tile-separator">
                <div
                  className={`tile-wrapper ${selectedTileId === tile.id ? 'tile-wrapper-selected' : ''} ${isHint ? 'tile-wrapper-hint' : ''}`}
                  onClick={() => handleTileClick(tile.id)}
                >
                  {isHint && <span className="tile-hint-badge">荐</span>}
                  <div className={`tile tile-drawn ${selectedTileId === tile.id ? 'tile-selected' : ''} ${isP0Turn || isP0MeldDiscard ? 'tile-clickable' : ''} ${tile.isAka ? 'tile-aka' : ''} ${isHint ? 'tile-hint' : ''}`}>
                    {renderTileContent(tile.code, tile.isAka)}
                  </div>
                </div>
              </div>
            );
          })()}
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

        {/* 游戏日志（最后5条） */}
        <div className="game-log">
          {state.log.slice(-5).map((msg, i) => (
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

function renderTileContent(code: number, isAka?: boolean) {
  const man = code >= 11 && code <= 19;
  const pin = code >= 21 && code <= 29;
  const sou = code >= 31 && code <= 39;

  if (man || pin || sou) {
    const num = man ? code - 10 : pin ? code - 20 : code - 30;
    const suit = man ? '万' : pin ? '筒' : '索';
    const color = man ? '#cc2200' : pin ? '#1155cc' : '#116611';
    return (
      <div className="tile-content" style={{ color: isAka ? '#cc2200' : color }}>
        <span className="tile-num">{isAka ? '★' : num}</span>
        <span className="tile-suit">{suit}</span>
      </div>
    );
  }

  const honorMap: Record<number, [string, string]> = {
    41: ['東', '#444'], 42: ['南', '#444'], 43: ['西', '#444'], 44: ['北', '#444'],
    51: ['白', '#999'], 52: ['發', '#116611'], 53: ['中', '#cc2200'],
  };
  const [char, color] = honorMap[code] ?? ['?', '#333'];
  return (
    <div className="tile-content" style={{ color }}>
      <span className="tile-honor">{char}</span>
    </div>
  );
}

export default GameBoard;
