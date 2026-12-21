<!-- markdownlint-disable MD060 -->
# 日本立直麻将 / 日本リーチ麻雀 / Japanese Riichi Mahjong

> 一款完整规则的日本立直麻将单人对战游戏，支持三档 CPU 难度，中文界面。
> 完全なルールを持つ日本リーチ麻雀シングルプレイヤーゲーム。3段階CPU難易度、中国語インターフェース。
> A single-player Japanese Riichi Mahjong game with full rules, three CPU difficulty levels, and a Chinese-language interface.

---

## 目录 / 目次 / Table of Contents

- [中文说明](#中文说明)
- [AI 策略、模拟命令和实测结果](docs/ai-simulation.md)
- [日本語説明](#日本語説明)
- [English Guide](#english-guide)

---

## 中文说明

### 功能特性

| 功能 | 说明 |
|------|------|
| 完整役种 | 全部普通役 + 役满 + 双役满（含国士十三面、四暗刻单骑、纯正九莲等） |
| 1人对3CPU | 三个 CPU 同时设为初级 / 中级 / 高级 |
| 赤宝牌 | 红5万、红5筒、红5索各1张 |
| 完整副露 | 吃、碰、明杠、暗杠、加杠，以及槍杠（chankan） |
| 立直系统 | 双立直、一发、振听（永久 / 临时）、门前清 |
| 符番计算 | 自动计算符数与番数，覆盖满贯 / 跳满 / 倍满 / 三倍满 / 役满 |
| 打牌建议 | 根据桌面明牌（四家河牌 + 副露牌）统计有效牌，高亮推荐弃牌 |
| 音效 | Web Audio API 合成音（打牌、摸牌、碰/吃/杠、立直、和牌、流局） |
| 中文界面 | 全程简体中文显示 |

### 系统要求

- **Node.js** >= 18
- **npm** >= 9（或 pnpm / yarn）
- 现代浏览器：Chrome 90+ / Firefox 90+ / Edge 90+ / Safari 15+

### 安装与运行

```bash
# 1. 克隆项目
git clone https://github.com/DouglasWang168/riichi-mahjong
cd riichi-mahjong

# 2. 安装依赖
npm install

# 3. 启动开发服务器（支持热更新）
npm run dev
# 打开浏览器访问 http://localhost:5173

# 4. 构建生产版本
npm run build
# 输出到 dist/ 目录

# 5. 本地预览生产版本
npm run preview
```

### 可用命令

| 命令 | 说明 |
|------|------|
| `npm run dev` | 启动开发服务器（热模块替换） |
| `npm run build` | TypeScript 类型检查 + 打包 |
| `npm run preview` | 本地预览生产版本 |
| `npm run lint` | 运行 ESLint 检查 |

### 游戏操作说明

1. 打开浏览器，进入菜单页面
2. 选择 CPU 难度（初级 / 中级 / 高级）
3. 点击 **开始游戏**
4. **自己回合**：点击一张手牌选中（牌会上浮），再点击 **打出XXX** 按钮打出；或直接双击打出
5. **等待响应**：他家打出牌后，会出现 荣和 / 碰 / 吃 / 杠 / 跳过 按钮
6. **立直**：点击 **立直** 按钮，选择要打出的牌，确认即可
7. **打牌建议**：手牌上方绿色提示栏，显示推荐弃牌及有效牌张数

### 项目结构

```text
src/
├── audio/
│   └── soundEngine.ts       # Web Audio API 音效合成
├── components/
│   ├── ActionPanel.tsx       # 操作按钮面板
│   ├── DiscardArea.tsx       # 河牌区域
│   ├── GameBoard.tsx         # 主棋盘布局
│   ├── InfoPanel.tsx         # 场况信息（局数/宝牌/剩余牌山）
│   ├── MeldComp.tsx          # 副露渲染
│   ├── TileComp.tsx          # 单张牌渲染
│   └── WinDialog.tsx         # 和牌 / 流局弹窗
├── core/
│   ├── discardAdvisor.ts     # 打牌建议算法
│   ├── gameEngine.ts         # 纯函数游戏状态机
│   ├── handAnalyzer.ts       # 向听数、和牌判断、等待牌
│   ├── scorer.ts             # 符番 / 点数计算
│   ├── tiles.ts              # 牌面编码工具函数
│   ├── wall.ts               # 牌山 / 王牌管理
│   └── yakuDetector.ts       # 役种检测（含役满）
├── hooks/
│   └── useSoundEffects.ts    # 音效触发 React Hook
├── store/
│   └── gameStore.ts          # Zustand 状态管理 + CPU 定时
├── types/
│   └── mahjong.ts            # 全局 TypeScript 类型定义
└── App.tsx                   # 应用入口 + 菜单页
```

### 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | 19 | UI 框架 |
| TypeScript | 5.9 | 类型安全 |
| Vite | 7 | 构建工具 / 开发服务器 |
| Zustand | 5 | 轻量状态管理 |
| Web Audio API | 原生 | 音效合成（无需音频文件） |

---

## 日本語説明

### 機能一覧

| 機能 | 説明 |
|------|------|
| 全役種対応 | 通常役すべて＋役満＋ダブル役満（国士十三面・四暗刻単騎・純正九蓮等） |
| 1人対3CPU | CPU3体すべてを初級・中級・上級から選択可能 |
| 赤ドラ | 赤五萬・赤五筒・赤五索 各1枚 |
| 副露完全対応 | チー・ポン・明槓・暗槓・加槓・槍槓 |
| リーチシステム | ダブルリーチ・一発・フリテン（永久/一時）・門前清 |
| 符飜計算 | 符数・飜数の自動計算、満貫/跳満/倍満/三倍満/役満 |
| 打牌アドバイス | 場のオープン牌（捨て牌＋副露牌）から有効牌を算出し最適打牌をハイライト |
| 効果音 | Web Audio API による合成音（切り・ツモ・鳴き・リーチ・和了・流局） |

### 動作環境

- **Node.js** >= 18
- **npm** >= 9（または pnpm / yarn）
- モダンブラウザ：Chrome 90+ / Firefox 90+ / Edge 90+ / Safari 15+

### インストールと起動

```bash
# 1. リポジトリをクローン
git clone https://github.com/DouglasWang168/riichi-mahjong
cd riichi-mahjong

# 2. 依存パッケージをインストール
npm install

# 3. 開発サーバー起動（ホットリロード）
npm run dev
# ブラウザで http://localhost:5173 を開く

# 4. 本番ビルド
npm run build
# dist/ ディレクトリに出力される

# 5. 本番ビルドをローカルでプレビュー
npm run preview
```

### コマンド一覧

| コマンド | 説明 |
|---------|------|
| `npm run dev` | 開発サーバー起動（HMR） |
| `npm run build` | 型チェック＋本番ビルド |
| `npm run preview` | 本番ビルドのローカルプレビュー |
| `npm run lint` | ESLint 実行 |

### 技術スタック

| 技術 | バージョン | 用途 |
|------|-----------|------|
| React | 19 | UIフレームワーク |
| TypeScript | 5.9 | 型安全 |
| Vite | 7 | ビルドツール / 開発サーバー |
| Zustand | 5 | 軽量状態管理 |
| Web Audio API | ネイティブ | 効果音合成（音声ファイル不要） |

---

## English Guide

### Features

| Feature | Description |
|---------|-------------|
| Full Yaku Coverage | All standard yaku + yakuman + double yakuman (incl. kokushi 13-wait, suuankou tanki, etc.) |
| 1 Player vs 3 CPUs | All three CPUs share the same difficulty: Easy / Medium / Hard |
| Aka Dora | One red 5-man, one red 5-pin, one red 5-sou |
| Full Meld Support | Chi, Pon, Minkan, Ankan, Kakan, Chankan |
| Riichi System | Double riichi, ippatsu, furiten (permanent & temporary), menzen tsumo |
| Fu/Han Scoring | Automatic fu and han calculation; mangan / haneman / baiman / sanbaiman / yakuman |
| Discard Advisor | Counts remaining useful tiles from all visible board tiles; highlights optimal discard |
| Sound Effects | Web Audio API synthesis — no audio files needed |
| Chinese UI | Fully localized in Simplified Chinese |

### Requirements

- **Node.js** >= 18
- **npm** >= 9 (or pnpm / yarn)
- Modern browser: Chrome 90+ / Firefox 90+ / Edge 90+ / Safari 15+

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/DouglasWang168/riichi-mahjong
cd riichi-mahjong

# 2. Install dependencies
npm install

# 3. Start the development server (hot reload)
npm run dev
# Open http://localhost:5173 in your browser

# 4. Build for production
npm run build
# Output goes to dist/

# 5. Preview the production build locally
npm run preview
```

### Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with hot module replacement |
| `npm run build` | Type-check and bundle for production |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |

### How to Play

1. Open the app in your browser and select a CPU difficulty on the menu screen
2. Click **开始游戏** (Start Game)
3. **Your turn** — Click a tile to select it (it lifts up), then click the **打出** (Discard) button; or double-click to discard directly
4. **Claim window** — After another player discards, buttons appear: Ron / Pon / Chi / Kan / Skip
5. **Riichi** — Click **立直**, select the tile you want to discard, then confirm
6. **Hint bar** — A green bar above your hand shows the recommended discard and how many useful tiles remain

### Project Structure

```text
src/
├── audio/soundEngine.ts      # Web Audio API sound synthesis
├── core/
│   ├── tiles.ts              # Tile encoding & utilities
│   ├── wall.ts               # Wall / dead wall management
│   ├── handAnalyzer.ts       # Shanten number, tenpai waits, decomposition
│   ├── yakuDetector.ts       # All yaku detection incl. yakuman
│   ├── scorer.ts             # Fu / han / score calculation
│   ├── gameEngine.ts         # Pure-function game state machine
│   └── discardAdvisor.ts     # Optimal discard advisor
├── ai/cpuPlayer.ts           # Three-tier CPU AI
├── store/gameStore.ts        # Zustand store + CPU action scheduling
├── hooks/useSoundEffects.ts  # Sound effect React hook
├── types/mahjong.ts          # All TypeScript type definitions
└── components/               # React UI components
```

### Tech Stack

| Technology | Version | Purpose |
|------------|---------|---------|
| React | 19 | UI framework |
| TypeScript | 5.9 | Type safety |
| Vite | 7 | Build tool & dev server |
| Zustand | 5 | Lightweight state management |
| Web Audio API | Native | Sound synthesis (no audio files) |

---

## License / 许可证 / ライセンス

MIT
