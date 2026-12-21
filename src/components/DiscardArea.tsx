import type { PlayerState } from '../types/mahjong';
import { getTileShort } from '../core/tiles';
import TileComp from './TileComp';

interface DiscardAreaProps {
  player: PlayerState;
  position: 'bottom' | 'top' | 'left' | 'right';
  lastDiscardId?: string;
  claimed: Map<string, string>;
}

export default function DiscardArea({ player, position, lastDiscardId, claimed }: DiscardAreaProps) {
  return (
    <div className={`discard-area discard-${position}`}>
      {player.discards.map((tile) => {
        const call = claimed.get(tile.id);
        const riichi = tile.id === player.riichiDiscardId;
        const title = [riichi && '立直宣言', getTileShort(tile.code), call && `已被${call}`]
          .filter(Boolean)
          .join(' · ');
        return (
          <div
            key={tile.id}
            title={call || riichi ? title : undefined}
            aria-label={title}
            className={`river-slot${riichi ? ' river-riichi' : ''}`}
          >
            {call ? (
              <span className="river-claimed">已{call.slice(-1)}</span>
            ) : (
              <TileComp tile={tile} small className={tile.id === lastDiscardId ? 'tile-last-discard' : ''} />
            )}
            {riichi && <span className="river-declaration">立直</span>}
          </div>
        );
      })}
    </div>
  );
}
