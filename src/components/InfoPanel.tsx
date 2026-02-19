// ============================================================
// 信息面板（宝牌/场信息/剩余牌数）
// ============================================================
import React from 'react';
import type { GameState } from '../types/mahjong';
import { getDoraFromIndicator } from '../core/tiles';
import TileComp from './TileComp';

const WIND_CN: Record<string, string> = { east: '东', south: '南', west: '西', north: '北' };
const ROUND_CN = ['一', '二', '三', '四'];

interface InfoPanelProps {
  gameState: GameState;
}

const InfoPanel: React.FC<InfoPanelProps> = ({ gameState }) => {
  const {
    roundWind, roundNumber, honba, riichiSticks,
    doraIndicators, wall, players
  } = gameState;

  return (
    <div className="info-panel">
      {/* 场信息 */}
      <div className="round-info">
        <div className="round-label">
          {WIND_CN[roundWind]}{ROUND_CN[roundNumber - 1] ?? roundNumber}局
        </div>
        <div className="honba-info">
          {honba > 0 && <span className="honba">{honba}本场</span>}
          {riichiSticks > 0 && <span className="riichi-sticks">供:{riichiSticks}×1000</span>}
        </div>
        <div className="wall-count">剩余: {wall.length}张</div>
      </div>

      {/* 宝牌指示牌 */}
      <div className="dora-section">
        <div className="dora-label">宝牌指示牌</div>
        <div className="dora-tiles">
          {doraIndicators.map((tile, i) => (
            <div key={i} className="dora-pair">
              <TileComp tile={tile} small />
              <span className="dora-arrow">→</span>
              <TileComp code={getDoraFromIndicator(tile.code)} small />
            </div>
          ))}
          {/* 未翻的宝牌指示牌（背面） */}
          {Array.from({ length: Math.max(0, 5 - doraIndicators.length) }).map((_, i) => (
            <TileComp key={`back-${i}`} faceDown small />
          ))}
        </div>
      </div>

      {/* 分数表 */}
      <div className="score-table">
        {players.map(p => (
          <div key={p.id} className={`score-row ${p.wind === 'east' ? 'dealer' : ''}`}>
            <span className="score-wind">{WIND_CN[p.wind]}</span>
            <span className="score-name">{p.name}</span>
            <span className="score-value">{p.score.toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default InfoPanel;
