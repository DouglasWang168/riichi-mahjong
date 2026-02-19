// ============================================================
// 单张牌渲染组件
// ============================================================
import React from 'react';
import type { Tile, TileCode } from '../types/mahjong';
import { getSuit, getNumber } from '../core/tiles';

interface TileCompProps {
  tile?: Tile;          // 有tile则显示正面
  code?: TileCode;      // 或直接传code
  isAka?: boolean;
  faceDown?: boolean;   // 背面
  selected?: boolean;   // 选中状态
  highlighted?: boolean;// 提示状态
  small?: boolean;      // 小号显示（河牌）
  onClick?: () => void;
  className?: string;
  rotated?: boolean;    // 旋转90度（副露中被吃/碰的那张）
}

const SUIT_COLORS: Record<string, string> = {
  man: '#cc2200',    // 万：深红
  pin: '#1155cc',   // 筒：深蓝
  sou: '#116611',   // 索：深绿
  wind: '#333333',  // 风：黑
  dragon: '#333333',// 三元默认
};

const DRAGON_COLORS: Record<number, string> = {
  51: '#aaaaaa', // 白：灰
  52: '#116611', // 发：绿
  53: '#cc2200', // 中：红
};

function getTileContent(code: TileCode, isAka?: boolean): { main: string; suit: string } {
  const suit = getSuit(code);
  const num = getNumber(code);

  if (suit === 'man') return { main: isAka ? '★' : String(num), suit: '万' };
  if (suit === 'pin') return { main: isAka ? '★' : String(num), suit: '筒' };
  if (suit === 'sou') return { main: isAka ? '★' : String(num), suit: '索' };

  const honorMap: Record<number, string> = {
    41: '東', 42: '南', 43: '西', 44: '北',
    51: '白', 52: '發', 53: '中'
  };
  return { main: honorMap[code] ?? '?', suit: '' };
}

function getTileColor(code: TileCode, isAka?: boolean): string {
  if (isAka) return '#cc2200';
  if (code >= 51 && code <= 53) return DRAGON_COLORS[code];
  return SUIT_COLORS[getSuit(code)] ?? '#333';
}

const TileComp: React.FC<TileCompProps> = ({
  tile, code: codeProp, isAka: isAkaProp, faceDown,
  selected, highlighted, small, onClick, className, rotated
}) => {
  const code = tile?.code ?? codeProp ?? 0;
  const isAka = tile?.isAka ?? isAkaProp;

  const classes = [
    'tile',
    small ? 'tile-small' : '',
    selected ? 'tile-selected' : '',
    highlighted ? 'tile-highlighted' : '',
    faceDown ? 'tile-back' : '',
    rotated ? 'tile-rotated' : '',
    onClick ? 'tile-clickable' : '',
    className ?? '',
  ].filter(Boolean).join(' ');

  if (faceDown) {
    return (
      <div className={classes} onClick={onClick} title="背面">
        <div className="tile-back-inner" />
      </div>
    );
  }

  const { main, suit } = getTileContent(code, isAka);
  const color = getTileColor(code, isAka);

  return (
    <div className={classes} onClick={onClick} title={main + suit}>
      <div className="tile-content" style={{ color }}>
        {suit ? (
          <>
            <span className="tile-num">{main}</span>
            <span className="tile-suit">{suit}</span>
          </>
        ) : (
          <span className="tile-honor">{main}</span>
        )}
      </div>
    </div>
  );
};

export default TileComp;
