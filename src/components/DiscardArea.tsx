// ============================================================
// 河牌区域（打出的牌）
// ============================================================
import React from 'react';
import type { Tile } from '../types/mahjong';
import TileComp from './TileComp';

interface DiscardAreaProps {
  discards: Tile[];
  position?: 'bottom' | 'top' | 'left' | 'right';
  lastDiscardId?: string;   // 高亮最后打出的牌
  isRiichi?: boolean;
}

const DiscardArea: React.FC<DiscardAreaProps> = ({
  discards, position = 'bottom', lastDiscardId
}) => {
  return (
    <div className={`discard-area discard-${position}`}>
      {discards.map((tile) => (
        <TileComp
          key={tile.id}
          tile={tile}
          small={true}
          className={tile.id === lastDiscardId ? 'tile-last-discard' : ''}
        />
      ))}
    </div>
  );
};

export default DiscardArea;
