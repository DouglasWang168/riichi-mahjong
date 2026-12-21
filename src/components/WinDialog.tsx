// ============================================================
// 和牌/流局结果弹窗
// ============================================================
import React from 'react';
import type { GameState, WinResult, RyuukyokuResult } from '../types/mahjong';
import MeldComp from './MeldComp';
import TileComp from './TileComp';

interface WinDialogProps {
  gameState: GameState;
  onNextRound: () => void;
  onRestart: () => void;
}

const WinDialog: React.FC<WinDialogProps> = ({ gameState, onNextRound, onRestart }) => {
  const { winResult, ryuukyokuResult, players, phase } = gameState;

  if (phase === 'win' && winResult) {
    return <WinResultPanel result={winResult} players={players} onNextRound={onNextRound} onRestart={onRestart} />;
  }

  if (phase === 'ryuukyoku' && ryuukyokuResult) {
    return <RyuukyokuPanel result={ryuukyokuResult} players={players} onNextRound={onNextRound} onRestart={onRestart} />;
  }

  if (phase === 'game_over') {
    return <GameOverPanel players={players} onRestart={onRestart} />;
  }

  return null;
};

const WIND_CN: Record<string, string> = { east: '东', south: '南', west: '西', north: '北' };

const WinResultPanel: React.FC<{
  result: WinResult;
  players: GameState['players'];
  onNextRound: () => void;
  onRestart: () => void;
}> = ({ result, players, onNextRound, onRestart }) => {
  const winner = players[result.winner];
  const loser = result.loser !== undefined ? players[result.loser] : null;

  return (
    <div className="dialog-overlay">
      <div className="dialog win-dialog">
        <div className="dialog-title">
          {winner.name} {result.winType === 'tsumo' ? '自摸' : '荣和'}！
        </div>

        <section className="winning-hand" aria-label="完整和牌">
          <div className="win-concealed" aria-label="手牌">
            {winner.hand.map(t => <TileComp key={t.id} tile={t} small />)}
          </div>
          {winner.melds.map(m => (
            <MeldComp key={m.tiles[0].id} meld={m} ownerWind={winner.wind} small reveal />
          ))}
          <div className="winning-tile">
            <span>{result.winType === 'tsumo' ? '自摸牌' : '荣和牌'}</span>
            <TileComp tile={result.winTile} small />
          </div>
        </section>

        {loser && (
          <div className="loser-info">点炮：{loser.name}</div>
        )}

        {/* 役种列表 */}
        <div className="yaku-list">
          {result.yaku.map((y, i) => (
            <div key={i} className="yaku-item">
              <span className="yaku-name">{y.displayName}</span>
              <span className="yaku-han">
                {y.isYakuman ? (y.yakumanMultiplier === 2 ? '双役满' : '役满') : `${y.han}番`}
              </span>
            </div>
          ))}
          {result.indicatorDoraCount > 0 && (
            <div className="yaku-item">
              <span className="yaku-name">指示宝牌</span>
              <span className="yaku-han">{result.indicatorDoraCount}番</span>
            </div>
          )}
          {result.akaDoraCount > 0 && (
            <div className="yaku-item">
              <span className="yaku-name">赤宝牌</span>
              <span className="yaku-han">{result.akaDoraCount}番</span>
            </div>
          )}
          {result.uraDoraCount > 0 && (
            <div className="yaku-item">
              <span className="yaku-name">里宝牌</span>
              <span className="yaku-han">{result.uraDoraCount}番</span>
            </div>
          )}
        </div>

        {/* 番符与得分 */}
        <div className="score-summary">
          <div className="score-label">
            {result.scoreLabel}
            {result.isMangan && (result.fu ? ` · ${result.han}番 ${result.fu}符` : ' · 不计番符')}
          </div>
        </div>

        {result.fuDetails.length > 0 && (
          <div className="fu-details" aria-label="符数明细">
            <strong>符数明细</strong>
            {result.fuDetails.map((line,i) => <span key={i}>{line}</span>)}
          </div>
        )}

        {/* 宝牌展示 */}
        {result.doraIndicators.length > 0 && (
          <div className="dora-reveal">
            <span>宝牌指示牌：</span>
            {result.doraIndicators.map((t, i) => <TileComp key={i} tile={t} small />)}
          </div>
        )}
        {result.uraDoraIndicators.length > 0 && (
          <div className="dora-reveal">
            <span>里宝牌指示牌：</span>
            {result.uraDoraIndicators.map((t, i) => <TileComp key={i} tile={t} small />)}
          </div>
        )}

        {/* 点数变化 */}
        <div className="payments">
          {players.map((p, i) => (
            <div key={i} className={`payment-row ${result.payments[i] > 0 ? 'payment-gain' : result.payments[i] < 0 ? 'payment-loss' : ''}`}>
              <span>{WIND_CN[p.wind]} {p.name}</span>
              <span>{result.payments[i] > 0 ? '+' : ''}{result.payments[i].toLocaleString()}</span>
              <span>→ {p.score.toLocaleString()}</span>
            </div>
          ))}
        </div>

        <div className="dialog-actions">
          <button className="btn btn-next" onClick={onNextRound}>下一局</button>
          <button className="btn btn-restart" onClick={onRestart}>重新开始</button>
        </div>
      </div>
    </div>
  );
};

const RYUUKYOKU_TYPES: Record<string, string> = {
  exhaustive: '荒牌流局',
  suufuurenda: '四风连打',
  suukantsu: '四杠散打',
  sanchahou: '三家和了',
  suuchariichi: '四家立直',
  kyuushutsukyuuhai: '九种九牌',
  nagashiMangan: '流局满贯',
};

const RyuukyokuPanel: React.FC<{
  result: RyuukyokuResult;
  players: GameState['players'];
  onNextRound: () => void;
  onRestart: () => void;
}> = ({ result, players, onNextRound, onRestart }) => {
  return (
    <div className="dialog-overlay">
      <div className="dialog ryuukyoku-dialog">
        <div className="dialog-title">{RYUUKYOKU_TYPES[result.type] ?? '流局'}</div>

        {result.tenpaiPlayers.length > 0 && (
          <div className="tenpai-info">
            听牌：{result.tenpaiPlayers.map(i => players[i].name).join('、')}
          </div>
        )}

        <div className="payments">
          {players.map((p, i) => (
            <div key={i} className={`payment-row ${result.payments[i] > 0 ? 'payment-gain' : result.payments[i] < 0 ? 'payment-loss' : ''}`}>
              <span>{WIND_CN[p.wind]} {p.name}</span>
              <span>{result.payments[i] !== 0 ? (result.payments[i] > 0 ? '+' : '') + result.payments[i].toLocaleString() : '-'}</span>
              <span>→ {p.score.toLocaleString()}</span>
            </div>
          ))}
        </div>

        <div className="dialog-actions">
          <button className="btn btn-next" onClick={onNextRound}>下一局</button>
          <button className="btn btn-restart" onClick={onRestart}>重新开始</button>
        </div>
      </div>
    </div>
  );
};

const GameOverPanel: React.FC<{
  players: GameState['players'];
  onRestart: () => void;
}> = ({ players, onRestart }) => {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const winner = sorted[0];

  return (
    <div className="dialog-overlay">
      <div className="dialog game-over-dialog">
        <div className="dialog-title">游戏结束</div>
        <div className="game-winner">
          优胜：{winner.name}（{winner.score.toLocaleString()}点）
        </div>

        <div className="final-scores">
          {sorted.map((p, rank) => (
            <div key={p.id} className={`final-score-row rank-${rank + 1}`}>
              <span className="rank">第{rank + 1}名</span>
              <span className="player-wind">{WIND_CN[p.wind]}</span>
              <span>{p.name}</span>
              <span>{p.score.toLocaleString()}点</span>
            </div>
          ))}
        </div>

        <div className="dialog-actions">
          <button className="btn btn-restart" onClick={onRestart}>再来一局</button>
        </div>
      </div>
    </div>
  );
};

export default WinDialog;
