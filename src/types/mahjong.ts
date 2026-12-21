// ============================================================
// 日本麻将 - 核心类型定义
// ============================================================

// 牌面编码（TileCode）：
// 11-19: 1-9万  21-29: 1-9筒  31-39: 1-9索
// 41:东 42:南 43:西 44:北  51:白 52:发 53:中
export type TileCode = number;

export interface Tile {
  id: string;       // 唯一实例标识符（用于React key）
  code: TileCode;   // 牌种代码
  isAka?: boolean;  // 是否为赤宝牌（红五）
}

// 副露类型
export type MeldType = 'chi' | 'pon' | 'minkan' | 'ankan' | 'kakan';

export interface Meld {
  type: MeldType;
  tiles: Tile[];          // 构成副露的牌
  calledTile?: Tile;      // 吃/碰/杠时声明的那张牌
  calledFrom?: number;    // 从哪个玩家处获得（0=自己/加杠，1=下家，2=对面，3=上家）
}

// 待牌类型（用于符数计算和役判断）
export type WaitType = 'ryanmen' | 'shanpon' | 'tanki' | 'kanchan' | 'penchan';

// 顺子/刻子/杠子结构（手牌分解时使用）
export interface MentsuBlock {
  type: 'shuntsu' | 'koutsu' | 'kantsu';
  codes: TileCode[];    // 构成该面子的牌码（排序后）
  isOpen: boolean;      // 是否为副露（明刻/明杠/吃）
}

// 手牌完整分解（用于役判断）
export interface HandDecomposition {
  jantai: TileCode;         // 雀头（对子）的牌码
  mentsu: MentsuBlock[];    // 面子列表（含副露）
  waitType: WaitType;
  winTile: TileCode;
}

// 风向类型
export type Wind = 'east' | 'south' | 'west' | 'north';

// 玩家状态
export interface PlayerState {
  id: number;
  name: string;
  isHuman: boolean;
  difficulty?: 'easy' | 'medium' | 'hard';
  hand: Tile[];             // 手牌（暗牌）
  melds: Meld[];            // 副露
  discards: Tile[];         // 河牌（打出的牌）
  score: number;            // 当前点数
  wind: Wind;               // 自风
  isRiichi: boolean;        // 是否立直
  isDoubleRiichi: boolean;  // 是否双立直
  riichiDiscardId?: string; // 立直宣言牌的实体 ID，被鸣走后仍保留
  riichiTurn: number;       // 立直时的巡数
  ippatsuAvailable: boolean;// 一发是否有效
  isFuriten: boolean;       // 当前舍牌振听或立直后见逃
  isRiichiFuriten: boolean; // 立直后见逃，本局持续
  isTempFuriten: boolean;   // 临时振听
  furitenTiles: TileCode[]; // 自己打出的等待牌
}

// 游戏阶段
export type GamePhase =
  | 'idle'          // 未开始
  | 'dealing'       // 发牌中
  | 'player_turn'   // 玩家摸牌后等待操作
  | 'discard_wait'  // 等待其他玩家吃碰杠荣
  | 'meld_discard'  // 副露后等待打牌
  | 'ryuukyoku'     // 流局
  | 'win'           // 和牌
  | 'game_over';    // 游戏结束

// 玩家可用的操作类型
export type ActionType =
  | 'discard'     // 打牌
  | 'tsumo'       // 自摸
  | 'ron'         // 荣和
  | 'riichi'      // 立直
  | 'chi'         // 吃
  | 'pon'         // 碰
  | 'minkan'      // 明杠（碰后再加一张相同的牌不算，这里指他人打出时四张）
  | 'ankan'       // 暗杠
  | 'kakan'       // 加杠
  | 'skip';       // 跳过

// 一个具体的操作选项
export interface ActionOption {
  type: ActionType;
  tile?: Tile;              // 相关的牌
  chiCombos?: TileCode[][]; // 吃牌时可能的组合
}

// 役种名称
export type YakuName =
  | 'riichi'          // 立直
  | 'ippatsu'         // 一发
  | 'menzenTsumo'     // 门前清自摸
  | 'pinfu'           // 平和
  | 'iipeiko'         // 一盃口
  | 'doubleRiichi'    // 双立直
  | 'tanyao'          // 断幺九
  | 'yakuhaiHaku'     // 役牌（白）
  | 'yakuhaiHatsu'    // 役牌（发）
  | 'yakuhaiChun'     // 役牌（中）
  | 'yakuhaiJikaze'   // 役牌（自风）
  | 'yakuhaiBakaze'   // 役牌（场风）
  | 'chanta'          // 混全带幺
  | 'ittsu'           // 一气通贯
  | 'sanshokuDoujun'  // 三色同顺
  | 'sanshokuDoukou'  // 三色同刻
  | 'sankantsu'       // 三杠子
  | 'toitoi'          // 对对和
  | 'sanankou'        // 三暗刻
  | 'shousangen'      // 小三元
  | 'honroutou'       // 混老头
  | 'chiitoitsu'      // 七对子
  | 'honitsu'         // 混一色
  | 'junchan'         // 纯全带幺九
  | 'ryanpeiko'       // 二盃口
  | 'chinitsu'        // 清一色
  | 'haitei'          // 海底摸月
  | 'houtei'          // 河底捞鱼
  | 'rinshan'         // 岭上开花
  | 'chankan'         // 槍槓
  | 'nagashiMangan'   // 流局满贯
  // 役满
  | 'tenhou'          // 天和
  | 'chiihou'         // 地和
  | 'kokushi'         // 国士无双
  | 'kokushiThirteen' // 国士无双十三面（双役满）
  | 'suuankou'        // 四暗刻
  | 'suuankouTanki'   // 四暗刻单骑（双役满）
  | 'daisangen'       // 大三元
  | 'tsuiisou'        // 字一色
  | 'ryuuiisou'       // 绿一色
  | 'chinroutou'      // 清老头
  | 'chuurenpoutou'   // 九莲宝灯
  | 'chuurenNineWait' // 纯正九莲宝灯（双役满）
  | 'shousuushii'     // 小四喜
  | 'daisuushii'      // 大四喜（双役满）
  | 'suukantsu';      // 四杠子

export interface YakuResult {
  name: YakuName;
  han: number;           // 番数（开面后降的已计算在内）
  displayName: string;   // 中文名称
  isYakuman: boolean;
  yakumanMultiplier: number; // 1=役满, 2=双役满
}

// 和牌类型
export type WinType = 'tsumo' | 'ron';

// 和牌结果
export interface WinResult {
  winType: WinType;
  winner: number;       // 赢家player index
  loser?: number;       // 点炮者（荣和时）
  winTile: Tile;
  yaku: YakuResult[];
  han: number;
  fu: number;
  baseScore: number;
  payments: number[];   // 各玩家点数变化（正=获得，负=支付）
  fuDetails: string[];
  indicatorDoraCount: number;
  akaDoraCount: number;
  doraCount: number;
  uraDoraCount: number;
  doraIndicators: Tile[];
  uraDoraIndicators: Tile[];
  isMangan: boolean;
  scoreLabel: string;   // '满贯'/'跳满'/'倍满'/'三倍满'/'役满'/'双役满'
}

// 流局结果
export interface RyuukyokuResult {
  type: 'exhaustive'      // 荒牌流局
    | 'suufuurenda'       // 四风连打
    | 'suukantsu'         // 四杠散打
    | 'sanchahou'         // 三家和
    | 'suuchariichi'      // 四家立直
    | 'kyuushutsukyuuhai' // 九种九牌
    | 'nagashiMangan';    // 流局满贯
  tenpaiPlayers: number[];  // 听牌的玩家
  payments: number[];       // 各玩家点数变化
}

// 完整游戏状态
export interface GameState {
  // 基本信息
  phase: GamePhase;
  players: PlayerState[];
  currentPlayerIndex: number;

  // 场信息
  roundWind: Wind;        // 场风（东/南）
  roundNumber: number;    // 局数（1-4东场/1-4南场）
  honba: number;          // 本场数
  riichiSticks: number;   // 场上立直棒数

  // 牌山
  wall: Tile[];           // 剩余牌山
  deadWall: Tile[];       // 王牌（14张）
  kanDrawsLeft: number;   // 剩余杠牌数量

  // 宝牌
  doraIndicators: Tile[];     // 宝牌指示牌（翻开的）
  uraDoraIndicators: Tile[];  // 里宝牌指示牌

  // 当前回合信息
  drawnTile?: Tile;           // 当前摸到的牌
  lastDiscard?: Tile;         // 最近打出的牌
  lastDiscardPlayer?: number; // 打出最近一张牌的玩家
  turnCount: number;          // 巡数（每人一轮为一巡）
  isFirstRound: boolean;      // 是否为第一巡（用于天和/地和/九种九牌判定）

  // 操作相关
  availableActions: ActionOption[];  // 当前玩家可用操作
  pendingActions: ActionOption[][];  // 各玩家待处理的操作（吃碰杠荣）
  waitingForPlayers: boolean[];      // 哪些玩家还未响应

  // 结果
  winResult?: WinResult;
  ryuukyokuResult?: RyuukyokuResult;

  // 日志
  log: string[];

  // 杠相关
  isKanDraw: boolean;   // 当前是否为杠后摸牌
  isRinshanWin: boolean;// 是否岭上开花
  chankanTile?: Tile;   // 槍槓的牌
}

// 难度
export type Difficulty = 'easy' | 'medium' | 'hard';
