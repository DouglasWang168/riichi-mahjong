// ============================================================
// 玩家区域（手牌+副露+河牌+信息）
// ============================================================
import React from 'react';
import type { PlayerState, GameState } from '../types/mahjong';
import { getTenpaiWaits, calculateShanten } from '../core/handAnalyzer';
import { getTileShort } from '../core/tiles';
import TileComp from './TileComp';
import MeldComp from './MeldComp';

const WIND_CN: Record<string, string> = { east: '东', south: '南', west: '西', north: '北' };

interface PlayerAreaProps {
  player: PlayerState;
  gameState: GameState;
  position: 'bottom' | 'top' | 'left' | 'right';
  onTileClick?: (tileId: string) => void;
  selectedTileId?: string;
  isCurrentTurn?: boolean;
}

const PlayerArea: React.FC<PlayerAreaProps> = ({
  player, gameState, position, onTileClick, selectedTileId, isCurrentTurn
}) => {
  const isHuman = player.isHuman;
  const isBottom = position === 'bottom';

  const hand13 = player.hand.map(t => t.code);
  const shanten = player.hand.length > 0
    ? calculateShanten(hand13, player.melds)
    : 8;

  const waits = shanten === 0 ? getTenpaiWaits(hand13, player.melds) : [];

  const drawnTile = isCurrentTurn && gameState.currentPlayerIndex === player.id
    ? gameState.drawnTile
    : undefined;

  return (
    <div className={`player-area player-${position} ${isCurrentTurn ? 'player-current' : ''} ${player.isRiichi ? 'player-riichi' : ''}`}>
      {/* 玩家信息条 */}
      <div className="player-info">
        <span className="player-wind">{WIND_CN[player.wind]}</span>
        <span className="player-name">{player.name}</span>
        <span className="player-score">{player.score.toLocaleString()}点</span>
        {player.isRiichi && <span className="badge-riichi">立直</span>}
        {isCurrentTurn && <span className="badge-turn">●</span>}
      </div>

      {/* 副露区域 */}
      {player.melds.length > 0 && (
        <div className="melds-area">
          {player.melds.map((m, i) => (
            <MeldComp key={i} meld={m} ownerWind={player.wind} small />
          ))}
        </div>
      )}

      {/* 手牌 */}
      {isBottom ? (
        <div className="hand-area">
          <div className="hand-tiles">
            {player.hand.map(tile => (
              <TileComp
                key={tile.id}
                tile={tile}
                selected={selectedTileId === tile.id}
                onClick={onTileClick ? () => onTileClick(tile.id) : undefined}
                highlighted={waits.includes(tile.code)}
              />
            ))}
          </div>
          {/* 摸到的牌（单独显示） */}
          {drawnTile && (
            <div className="drawn-tile-area">
              <TileComp
                tile={drawnTile}
                selected={selectedTileId === drawnTile.id}
                onClick={onTileClick ? () => onTileClick(drawnTile.id) : undefined}
                highlighted={waits.includes(drawnTile.code)}
              />
            </div>
          )}
        </div>
      ) : (
        <div className={`hand-area hand-${position}`}>
          {/* CPU手牌背面 */}
          {Array.from({ length: player.hand.length }).map((_, i) => (
            <TileComp key={i} faceDown small={position !== 'top'} />
          ))}
          {/* CPU摸的牌 */}
          {isCurrentTurn && gameState.drawnTile && position === 'top' && (
            <TileComp faceDown />
          )}
        </div>
      )}

      {/* 听牌提示 */}
      {isHuman && shanten === 0 && waits.length > 0 && (
        <div className="tenpai-hint">
          听牌：{waits.map(c => getTileShort(c)).join(' ')}
        </div>
      )}

      {/* 向听数提示（仅玩家） */}
      {isHuman && shanten > 0 && (
        <div className="shanten-hint">向听：{shanten}</div>
      )}
    </div>
  );
};

export default PlayerArea;
