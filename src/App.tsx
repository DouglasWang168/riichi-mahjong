import React, { useState } from 'react';
import { useGameStore, type CpuSpeed } from './store/gameStore';
import GameBoard from './components/GameBoard';
import './index.css';

type Screen = 'menu' | 'game';
type Difficulty = 'easy' | 'medium' | 'hard';

const DIFF_OPTIONS: { value: Difficulty; label: string; desc: string }[] = [
  { value: 'easy',   label: '初级', desc: '偶尔吃碰，不会防守' },
  { value: 'medium', label: '中级', desc: '合理副露，初步防守' },
  { value: 'hard',   label: '高级', desc: '高效打牌，注重防守' },
];

const App: React.FC = () => {
  const [screen, setScreen] = useState<Screen>('menu');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const { startGame, stopAutoPlay, cpuSpeed, setCpuSpeed, doubleClickDiscard, setDoubleClickDiscard } = useGameStore();

  const handleStart = () => {
    startGame(difficulty);
    setScreen('game');
  };

  if (screen === 'game') {
    return (
      <div className="app">
        <header className="app-header">
          <h1 className="app-title">日本麻将</h1>
          <div className="play-options">
            <label>CPU 速度
              <select value={cpuSpeed} onChange={e => setCpuSpeed(Number(e.target.value) as CpuSpeed)}>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={doubleClickDiscard}
                onChange={e => setDoubleClickDiscard(e.target.checked)} />
              双击出牌
            </label>
          </div>
          <button className="btn btn-menu" onClick={() => { stopAutoPlay(); setScreen('menu'); }}>返回菜单</button>
        </header>
        <main className="app-main">
          <GameBoard />
        </main>
      </div>
    );
  }

  return (
    <div className="app app-menu">
      <div className="menu-container">
        <h1 className="menu-title">日本立直麻将</h1>
        <p className="menu-subtitle">1人对3CPU · 完整规则 · 中文界面</p>

        <div className="menu-features">
          <div className="feature-item">🀄 完整役种（含役满/双役满）</div>
          <div className="feature-item">🎯 立直·一发·振听机制</div>
          <div className="feature-item">💎 赤宝牌（3张红五）</div>
          <div className="feature-item">📊 完整符番计算</div>
          <div className="feature-item">🌀 吃·碰·杠·立直操作</div>
          <div className="feature-item">🏆 东南两场制</div>
        </div>

        {/* 难度选择 */}
        <div className="menu-difficulty">
          <h3 className="diff-title">选择CPU难度</h3>
          <div className="diff-options">
            {DIFF_OPTIONS.map(opt => (
              <button
                key={opt.value}
                className={`btn diff-btn ${difficulty === opt.value ? 'diff-btn-active' : ''}`}
                onClick={() => setDifficulty(opt.value)}
              >
                <span className="diff-label">{opt.label}</span>
                <span className="diff-desc">{opt.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="menu-rules">
          <h3>规则说明</h3>
          <ul>
            <li>东南两场制（东场4局 + 南场4局）</li>
            <li>起始点数各25000点</li>
            <li>含赤宝牌（红5万/5筒/5索各1张）</li>
            <li>立直需花费1000点，需有役才能和牌</li>
          </ul>
        </div>

        <button className="btn btn-start" onClick={handleStart}>
          开始游戏（{DIFF_OPTIONS.find(o => o.value === difficulty)?.label}）
        </button>
      </div>
    </div>
  );
};

export default App;
