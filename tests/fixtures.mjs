import '../scripts/register.mjs';
const G = await import('../src/core/gameEngine.ts');
const H = await import('../src/core/handAnalyzer.ts');
const A = await import('../src/ai/cpuPlayer.ts');
const { useGameStore } = await import('../src/store/gameStore.ts');
const { createTile } = await import('../src/core/tiles.ts');
const tiles = codes => codes.map(c => createTile(c));
const ready = [11,12,13,16,17,21,22,23,34,35,36,51,51];
const noPair = [11,12,15,16,21,22,23,31,32,33,51,51,51];

function turn(hand, draw, index = 0) {
  const s = G.createInitialState();
  s.phase = 'player_turn';
  s.isFirstRound = false;
  s.turnCount = 8;
  s.currentPlayerIndex = index;
  s.wall = tiles([41,42,43,44,52]);
  s.deadWall = tiles([11,12,13,14,15,16,17,18,19,21,22,23,24,25]);
  s.players[index].hand = tiles(hand);
  s.drawnTile = createTile(draw);
  return s;
}

export { G, H, A, useGameStore, createTile, tiles, ready, noPair, turn };
