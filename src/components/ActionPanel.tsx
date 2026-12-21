// ============================================================
// 操作按钮面板（玩家操作区）
// ============================================================
import React, { useState } from 'react';
import type { GameState, TileCode } from '../types/mahjong';
import { tileName } from '../core/discardAdvisor';
import { getTileShort } from '../core/tiles';

interface ActionPanelProps {
  riichiMode: boolean;
  setRiichiMode: (active: boolean) => void;
  gameState: GameState;
  onDiscard: (tileId: string) => void;
  onTsumo: () => void;
  onRon: () => void;
  onRiichi: (tileId: string) => void;
  onChi: (combo: TileCode[]) => void;
  onPon: () => void;
  onMinkan: () => void;
  onAnkan: (code: TileCode) => void;
  onKakan: (code: TileCode) => void;
  onSkip: () => void;
  selectedTileId?: string;
}

const ActionPanel: React.FC<ActionPanelProps> = ({
  gameState, onDiscard, onTsumo, onRon, onRiichi, onChi, onPon, onMinkan,
  onAnkan, onKakan, onSkip, selectedTileId, riichiMode, setRiichiMode
}) => {
  const { phase, players, currentPlayerIndex, waitingForPlayers, availableActions, pendingActions } = gameState;
  const player = players[0]; // 玩家始终是index 0
  const [showChiOptions, setShowChiOptions] = useState(false);

  const isPlayerTurn = phase === 'player_turn' && currentPlayerIndex === 0;
  const isMeldDiscard = phase === 'meld_discard' && currentPlayerIndex === 0;
  const isWaiting = phase === 'discard_wait' && waitingForPlayers[0];

  // 自己回合的可用操作
  const drawnTile = gameState.drawnTile;
  const myActions = availableActions;
  const canTsumo = myActions.some(a => a.type === 'tsumo');
  const canAnkanList = myActions.flatMap(a => a.type === 'ankan' && a.tile ? [a.tile.code] : []);
  const canKakanList = myActions.flatMap(a => a.type === 'kakan' && a.tile ? [a.tile.code] : []);
  const riichiTiles = myActions.flatMap(a => a.type === 'riichi' && a.tile ? [a.tile] : []);
  const canRiichi = riichiTiles.length > 0;
  const riichiNames = [...new Set(riichiTiles.map(t => getTileShort(t.code)))];
  const selected = player.hand.find(t=>t.id===selectedTileId) ??
    (drawnTile?.id===selectedTileId ? drawnTile : undefined);

  // 等待响应时的操作
  const waitingActions = isWaiting ? pendingActions[0] : [];
  const canRon = waitingActions.some(a => a.type === 'ron');
  const canPonWait = waitingActions.some(a => a.type === 'pon');
  const canMinkanWait = waitingActions.some(a => a.type === 'minkan');
  const canChiWait = waitingActions.some(a => a.type === 'chi');
  const chiOptions = waitingActions.find(a => a.type === 'chi')?.chiCombos ?? [];

  // 打牌按钮
  const handleDiscard = () => {
    if (selectedTileId) onDiscard(selectedTileId);
  };

  return (
    <div className="action-panel">
      {/* 等待响应时 */}
      {isWaiting && (
        <div className="action-group action-claims">
          {canRon && (
            <button className="btn btn-ron" onClick={onRon}>
              荣和！
            </button>
          )}
          {canPonWait && (
            <button className="btn btn-pon" onClick={onPon}>
              碰
            </button>
          )}
          {canMinkanWait && (
            <button className="btn btn-kan" onClick={onMinkan}>
              杠
            </button>
          )}
          {canChiWait && (
            <div className="chi-options">
              <button className="btn btn-chi" onClick={() => setShowChiOptions(!showChiOptions)}>
                吃
              </button>
              {showChiOptions && chiOptions.map((combo, i) => (
                <button
                  key={i}
                  className="btn btn-chi-combo"
                  onClick={() => { onChi(combo); setShowChiOptions(false); }}
                >
                  {combo.map(c => getTileShort(c)).join('+')}
                </button>
              ))}
            </div>
          )}
          <button className="btn btn-skip" onClick={onSkip}>
            跳过
          </button>
        </div>
      )}

      {/* 自己回合 */}
      {(isPlayerTurn || isMeldDiscard) && !riichiMode && (
        <div className="action-group action-turn">
          {canTsumo && (
            <button className="btn btn-tsumo" onClick={onTsumo}>
              自摸！
            </button>
          )}

          {canAnkanList.map(code => (
            <button key={code} className="btn btn-kan" onClick={() => onAnkan(code)}>
              暗杠{getTileShort(code)}
            </button>
          ))}

          {canKakanList.map(code => (
            <button key={code} className="btn btn-kan" onClick={() => onKakan(code)}>
              加杠{getTileShort(code)}
            </button>
          ))}

          {canRiichi && (
            <button
              className={`btn btn-riichi ${riichiMode ? 'btn-active' : ''}`}
              onClick={() => setRiichiMode(true)}
            >
              立直
            </button>
          )}

          <div className="discard-steps">
            <span className={selected ? '' : 'active-step'}>① {player.isRiichi ? '选摸牌' : '选一张牌'}</span>
            <button className="btn btn-discard" disabled={!selected} onClick={handleDiscard}>
              ② 确认打出{selected && ' ' + tileName(selected)}
            </button>
          </div>
        </div>
      )}

      {/* 立直模式 */}
      {riichiMode && (
        <div className="action-group action-riichi-mode">
          <div className="hint riichi-hint">立直可打：{riichiNames.join('、')}</div>
          {selectedTileId && riichiTiles.some(t => t.id === selectedTileId) && (
            <button className="btn btn-riichi" onClick={() => {
              onRiichi(selectedTileId);
              setRiichiMode(false);
            }}>
              确认立直！
            </button>
          )}
          <button className="btn btn-cancel" onClick={() => setRiichiMode(false)}>
            取消
          </button>
        </div>
      )}

      {/* 对方回合提示 */}
      {!isPlayerTurn && !isMeldDiscard && !isWaiting && phase === 'player_turn' && (
        <div className="hint">
          {players[currentPlayerIndex]?.name} 回合中...
        </div>
      )}
    </div>
  );
};

export default ActionPanel;
