// ============================================================
// 副露渲染组件
// ============================================================
import React from 'react';
import type { Meld } from '../types/mahjong';
import TileComp from './TileComp';

interface MeldCompProps {
  meld: Meld;
  small?: boolean;
}

const MeldComp: React.FC<MeldCompProps> = ({ meld, small }) => {
  const { type, tiles } = meld;

  return (
    <div className={`meld meld-${type} ${small ? 'meld-small' : ''}`}>
      {tiles.filter(Boolean).map((tile, idx) => {
        // 吃碰时，被声明的那张牌略微旋转或标记
        const isCalledTile = type !== 'ankan' && idx === 0 && tile.id === meld.calledTile?.id;
        const isHorizontal = isCalledTile;
        return (
          <TileComp
            key={tile.id}
            tile={tile}
            small={small}
            rotated={isHorizontal}
            className={isCalledTile ? 'meld-called' : ''}
          />
        );
      })}
    </div>
  );
};

export default MeldComp;
