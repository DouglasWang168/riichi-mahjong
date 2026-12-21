import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Run the app's extensionless TS imports with Node 22.18+ or Node 24.
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith('.ts') && specifier.startsWith('.') && !specifier.endsWith('.ts')) {
      return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  },
});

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

test('extra taatsu cannot replace the pair or produce false waits', () => {
  assert.equal(H.calculateShanten(noPair), 1);
  assert.deepEqual(H.getTenpaiWaits(noPair), []);
  for (const c of [13,14,17]) assert.equal(H.isWinningHand(noPair, c), false);
  assert.deepEqual(G.getRiichiDiscards(turn(noPair, 44), 0), []);
  assert.deepEqual(H.getTenpaiWaits(ready), [15,18]);
});

test('seven pairs needs seven distinct kinds, kokushi and open waits still work', () => {
  assert.equal(H.calculateShanten([11,11,11,19,19,21,21,29,29,31,31,39,39]), 1);
  assert.deepEqual(H.getTenpaiWaits([11,11,19,19,21,21,29,29,31,31,39,39,41]), [41]);
  assert.equal(H.getTenpaiWaits([11,19,21,29,31,39,41,42,43,44,51,52,53]).length, 13);
  assert.deepEqual(H.getTenpaiWaits(ready.slice(3), 1), [15,18]);
  const impossible = [11,12,13,21,22,23,31,32,33,51,51,51,51];
  assert.equal(H.calculateShanten(impossible), 1);
  assert.deepEqual(H.getTenpaiWaits(impossible), []);
  assert.equal(H.isWinningHand(impossible, 51), false);
});

test('all difficulties minimize shanten on the review fixture', () => {
  const s = turn([12,13,16,21,22,24,27,29,31,32,33,51,53], 39, 1);
  const p = s.players[1];
  const hand = [...p.hand, s.drawnTile];
  for (const level of ['easy','medium','hard']) {
    p.difficulty = level;
    const d = A.decideCPUTurn(s, 1);
    assert.equal(d.action, 'discard');
    assert.equal(H.calculateShanten(hand.filter(t => t.id !== d.tileId).map(t => t.code)), 3);
  }
});

test('riichi validates the actual discard before taking the deposit', () => {
  const s = turn([44, ...ready.slice(1)], 11);
  const [valid, invalid] = s.players[0].hand;
  assert.deepEqual(G.getRiichiDiscards(s, 0).map(t => t.id), [valid.id]);
  assert.equal(G.applyRiichi(s, 0, invalid.id), s);
  assert.equal(G.applyRiichi(s, 0, 'missing'), s);
  const next = G.applyRiichi(s, 0, valid.id);
  assert.equal(next.players[0].score, 24000);
  assert.equal(next.riichiSticks, 1);
  assert.equal(next.lastDiscard.id, valid.id);
  assert.equal(next.players[0].isRiichi, true);
  s.wall.length = 3;
  assert.equal(G.applyRiichi(s, 0, valid.id), s);
});

test('riichi locks discards for both human and CPU without blocking tsumo', () => {
  for (const i of [0,1]) {
    const s = turn(ready, 44, i);
    const p = s.players[i];
    p.isRiichi = true;
    assert.equal(G.applyDiscard(s, i, p.hand[0].id), s);
    assert.equal(G.applyRiichi(s, i, s.drawnTile.id), s);
    assert.deepEqual(A.decideCPUTurn(s, i), {action:'discard', tileId:s.drawnTile.id});
    assert.equal(G.applyDiscard(s, i, s.drawnTile.id).lastDiscard.id, s.drawnTile.id);
    s.drawnTile = createTile(18);
    assert.equal(A.decideCPUTurn(s, i).action, 'tsumo');
  }
});

test('post-riichi closed kan requires the fourth draw and unchanged waits', () => {
  const s = turn([41,41,41,...ready.slice(3)], 41);
  s.players[0].isRiichi = true;
  assert.equal(G.applyAnkan(s, 0, 41).players[0].melds.length, 1);
  const changed = turn([11,11,11,12,13,21,22,23,31,32,33,51,51], 11);
  changed.players[0].isRiichi = true;
  assert.equal(G.applyAnkan(changed, 0, 11), changed);
  assert.ok(!G.getAvailableActionsForTurn(changed, 0).some(a => a.type === 'ankan'));
});

for (const [action, group] of [['playerChi',[16,17]], ['playerPon',[18,18]], ['playerMinkan',[18,18,18]], ['playerSkip',[16,17]]]) {
  test('CPU ron takes priority over ' + action, () => {
    const s = turn([11,12,13,14,15,19,23,26,29,31,39,41,44], 18, 3);
    s.players[0].hand = tiles([...group,...[19,21,22,25,29,31,33,35,38,41,44].slice(0,13-group.length)]);
    s.players[1].hand = tiles(ready);
    s.players[1].isRiichi = true;
    const waiting = G.applyDiscard(s, 3, s.drawnTile.id);
    assert.ok(waiting.pendingActions[0].some(a => a.type === action.slice(6).toLowerCase()));
    assert.ok(waiting.pendingActions[1].some(a => a.type === 'ron'));
    useGameStore.setState({state:waiting});
    useGameStore.getState()[action](group);
    const result = useGameStore.getState().state.winResult;
    assert.equal(result.winner, 1);
    assert.equal(result.loser, 3);
  });
}
