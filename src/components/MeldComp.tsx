import type { Meld, Wind } from '../types/mahjong';
import TileComp from './TileComp';

import { windOrder, windName } from '../core/river';

const labels = { chi: '吃', pon: '碰', minkan: '明杠', kakan: '加杠', ankan: '暗杠' };

interface MeldCompProps {
  meld: Meld;
  ownerWind: Wind;
  small?: boolean;
  reveal?: boolean;
}

export default function MeldComp({ meld, ownerWind, small, reveal }: MeldCompProps) {
  const { type, tiles, calledFrom, calledTile } = meld;
  const source = calledFrom && windOrder[(windOrder.indexOf(ownerWind) + calledFrom) % 4];
  const label = labels[type] + (source ? ` · 来自${windName(source)}家` : '');
  // Keep red fives visible between the two face-down ends of a closed kan.
  const display = tiles.slice();
  const red = display.findIndex((t) => t.isAka);
  if (type === 'ankan' && !reveal && (red === 0 || red === 3)) {
    [display[1], display[red]] = [display[red], display[1]];
  }
  return (
    <div className={`meld meld-${type} ${small ? 'meld-small' : ''}`} aria-label={label}>
      <span className="meld-label">{label}</span>
      <div className="meld-tiles">
        {display.map((tile, i) => {
          const called = tile.id === calledTile?.id;
          const back = !reveal && type === 'ankan' && (i === 0 || i === 3);
          return (
            <TileComp
              key={tile.id}
              tile={tile}
              faceDown={back}
              small={small}
              rotated={called}
              className={called ? 'meld-called' : ''}
            />
          );
        })}
      </div>
    </div>
  );
}
