import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A, G, H, turn, tiles, ready, createTile, useGameStore } from './fixtures.mjs';
const { publicView } = await import('../src/ai/view.ts');
const { danger } = await import('../src/ai/defense.ts');
const { rankDiscards, ukeire } = await import('../src/ai/ukeire.ts');
const { placement, handValue } = await import('../src/ai/strategy.ts');
const { claim, forbiddenAfterCall } = await import('../src/ai/policy.ts');
const { Shape } = await import('../src/core/shape.ts');
const { codeToIdx, idxToCode } = await import('../src/core/tiles.ts');
const { createFullWall, shuffleWall } = await import('../src/core/wall.ts');
import { randomFor } from '../scripts/engine.mjs';

const poor = [12, 13, 16, 21, 22, 24, 27, 29, 31, 32, 33, 51, 53];
function position(hand = poor, draw = 39) {
  const s = turn(hand, draw, 3);
  s.wall = createFullWall().slice(0, 50);
  return s;
}
const view = (s) => publicView(s, 3, G.getAvailableActionsForTurn(s, 3));

test('view exposes no hidden data and accepts unreadable opponents and wall contents', () => {
  const s = position();
  const move = A.decideCPUTurn(s, 3);
  const deny = () => {
    throw Error('private information read');
  };
  for (const p of s.players.slice(0, 3)) Object.defineProperty(p, 'hand', { get: deny });
  s.wall = new Proxy(s.wall, { get: (target, key) => (key === 'length' ? target.length : deny()) });
  for (const k of ['deadWall', 'uraDoraIndicators']) Object.defineProperty(s, k, { get: deny });
  assert.deepEqual(A.decideCPUTurn(s, 3), move);
  const v = view(s);
  assert.ok(!('wall' in v) && v.foes.every((p) => !('hand' in p)));
});

test('discarded, called and indicator tiles consume outs exactly once', () => {
  const s = position(ready, 44);
  const called = createTile(15);
  s.players[0].discards = [called];
  s.players[1].melds = [
    { type: 'chi', tiles: [called, ...tiles([16, 17])], calledTile: called, calledFrom: 3 },
  ];
  s.doraIndicators = tiles([18]);
  const v = view(s);
  assert.deepEqual(ukeire(new Shape(ready, 0), v.seen, 0), { outs: 6, draws: [15, 18] });
});

test('cached suit updates match full recomputation, special hands and open shapes', () => {
  const rng = randomFor(187);
  for (let n = 0; n < 120; n++) {
    const g = n % 5;
    const h = shuffleWall(createFullWall(), rng)
      .slice(0, 13 - g * 3)
      .map((t) => t.code);
    const shape = new Shape(h, g);
    for (let i = 0; i < 34; i++) {
      if (shape.counts[i] === 4) continue;
      const next = [...h, idxToCode(i)];
      assert.equal(shape.afterDraw(i), H.calculateShanten(next, g));
      assert.equal(shape.afterDraw(i) === -1, H.isWinningHand(h, idxToCode(i), g));
    }
  }
  for (const [h, c] of [
    [[11, 11, 22, 22, 33, 33, 41, 41, 42, 42, 51, 51, 53], 53],
    [[11, 19, 21, 29, 31, 39, 41, 42, 43, 44, 51, 52, 53], 11],
  ]) {
    assert.equal(new Shape(h, 0).afterDraw(codeToIdx(c)), -1);
  }
});

test('hand efficiency favors more live draws and preserves a red five', () => {
  const s = position();
  const r = rankDiscards(view(s), [...s.players[3].hand, s.drawnTile]);
  const best = r.candidates[0];
  assert.ok(r.candidates.some((o) => o.shanten === best.shanten && o.outs < best.outs));
  assert.equal(best.outs, 31);
  const red = createTile(15, true);
  const normal = createTile(15);
  const pair = rankDiscards(view(s), [...s.players[3].hand.slice(0, 12), red, normal]);
  assert.equal(pair.candidates.find((o) => o.tile.code === 15).tile.id, normal.id);
  assert.ok(handValue(view(s), [red], false).points > handValue(view(s), [normal], false).points);
});

test('genbutsu, suji, one chance, kabe and visible honors are threat specific', () => {
  const v = view(position());
  const [a, b] = v.foes;
  a.riichi = b.riichi = true;
  const high = danger(v, a, 15);
  a.river = [12];
  assert.ok(danger(v, a, 15) < high);
  assert.equal(danger(v, a, 12), 0);
  assert.ok(danger(v, b, 12) > 0);
  v.seen[16] = 3;
  const one = danger(v, a, 15);
  v.seen[16] = 4;
  assert.ok(danger(v, a, 15) < one && one < high);
  const honor = danger(v, a, 51);
  v.seen[51] = 3;
  assert.ok(danger(v, a, 51) < honor);
});

test('hard AI folds even at a shanten cost but can push in last place', () => {
  const s = position();
  s.players[0].isRiichi = true;
  s.players[0].discards = tiles([12]);
  let r;
  const d = A.decideCPUTurn(s, 3, (info) => {
    r = info;
  });
  assert.equal(r.strategy, 'FULL_FOLD');
  assert.equal(d.tileId, s.players[3].hand[0].id);
  assert.equal(r.candidates[0].shanten, 4);
  s.roundWind = 'south';
  s.roundNumber = 4;
  s.players[3].score = 18500;
  assert.equal(placement(view(s)).needed, 6600);
  A.decideCPUTurn(s, 3, (info) => {
    r = info;
  });
  assert.equal(r.strategy, 'ATTACK');
  assert.equal(r.candidates[0].shanten, 3);
});

test('all-last leader takes dama with pinfu but declares when no yaku', () => {
  const s = position([...ready.slice(0, 11), 25, 25], 44);
  s.roundWind = 'south';
  s.roundNumber = 4;
  s.players[3].score = 34500;
  assert.equal(A.decideCPUTurn(s, 3).action, 'discard');
  s.players[3].hand = tiles(ready);
  assert.equal(A.decideCPUTurn(s, 3).action, 'riichi');
});

test('call policy accepts yakuhai, rejects yakuless chi and respects ron priority', () => {
  const s = position([11, 12, 13, 21, 22, 23, 34, 35, 51, 51, 26, 26, 42]);
  const v = view(s);
  v.draw = undefined;
  v.actions = [{ type: 'pon', tile: createTile(51) }];
  assert.equal(claim(v, 51).type, 'pon');
  v.actions.push({ type: 'ron' });
  assert.equal(claim(v, 51).type, 'ron');
  v.actions = [{ type: 'chi', tile: createTile(36), chiCombos: [[34, 35]] }];
  assert.equal(claim(v, 36).type, 'skip');
  assert.deepEqual(
    forbiddenAfterCall({ type: 'chi', calledTile: createTile(36), tiles: tiles([34, 35, 36]) }),
    [36, 33],
  );
});

test('state transitions leave the input state unchanged', () => {
  const s = G.startNewRound(G.createInitialState(), 0, randomFor(23));
  const snapshot = structuredClone(s);
  G.applyDiscard(s, 0, s.drawnTile.id);
  assert.deepEqual(s, snapshot);
});

test('restart preserves the selected difficulty for all three opponents', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    const store = useGameStore.getState();
    store.startGame(level);
    store.restartGame();
    const { players } = useGameStore.getState().state;
    assert.deepEqual(
      players.slice(1).map((p) => p.difficulty),
      [level, level, level],
    );
  }
});
