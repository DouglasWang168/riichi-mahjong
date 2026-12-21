import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { G, ready, turn, tiles, createTile } from './fixtures.mjs';
const { getDiscardAdvice } = await import('../src/core/discardAdvisor.ts');
const { publicView } = await import('../src/ai/view.ts');

// Render the real TSX components through the project's existing Vite dependency.
const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  esbuild: { jsx: 'automatic' },
});
after(() => server.close());
const component = (name) => server.ssrLoadModule('/src/components/' + name + '.tsx');
const { claimedDiscards } = await import('../src/core/river.ts');
const { default: River } = await component('DiscardArea');
const { default: Meld } = await component('MeldComp');
const { default: WinDialog } = await component('WinDialog');
const { default: Hint } = await component('DiscardHint');
const { default: Actions } = await component('ActionPanel');
const html = (type, props) => renderToStaticMarkup(h(type, props));

for (const [code, name] of [
  [43, '西'],
  [52, '發'],
]) {
  test('called ' + code + ' stays in history but appears only once on the table', () => {
    const s = turn(ready, code);
    s.players[2].hand = tiles([code, code, ...ready.slice(0, 11)]);
    const pending = G.applyDiscard(s, 0, s.drawnTile.id);
    const passed = G.resolveAllClaims(pending, [{ type: 'skip', playerIndex: 2 }]);
    assert.equal(claimedDiscards(passed.players).size, 0);
    const n = G.resolveAllClaims(pending, [{ type: 'pon', playerIndex: 2 }]);
    const river = n.players[0].discards;
    assert.equal(river[0].id, s.drawnTile.id);
    n.players[1].discards.push(createTile(code));
    const claimed = claimedDiscards(n.players);
    const table =
      n.players.map((player) => html(River, { player, claimed })).join('') +
      html(Meld, { meld: n.players[2].melds[0], ownerWind: 'west', small: true });
    assert.equal(table.split('title="' + name + '"').length - 1, 4);
    assert.match(table, /已碰/);
    assert.match(table, /碰 · 来自东家/);
    assert.equal(publicView(n, 0, []).seen[code], 4);
  });
}

test('chi marks the real called tile even when it sorts into the middle', () => {
  const [one, two, three] = tiles([11, 12, 13]);
  const markup = html(Meld, {
    ownerWind: 'east',
    small: true,
    meld: {
      type: 'chi',
      calledFrom: 3,
      calledTile: two,
      tiles: [one, two, three],
    },
  });
  assert.match(markup, /吃 · 来自北家/);
  assert.match(markup, /meld-called" title="2万"/);
});

test('concealed kan has two covered ends during play and four faces in scoring', () => {
  const meld = { type: 'ankan', tiles: tiles([15, 15, 15, 15]), calledFrom: 0 };
  meld.tiles[0].isAka = true;
  const props = { meld, small: true, ownerWind: 'east' };
  const onTable = html(Meld, props);
  assert.equal(onTable.match(/title="背面"/g).length, 2);
  assert.match(onTable, /暗杠/);
  assert.match(onTable, /★/);
  assert.doesNotMatch(html(Meld, { ...props, reveal: true }), /title="背面"/);
  assert.equal(meld.tiles[0].isAka, true);
});

test('riichi marks the exact declaration, even after pon, and resets on new hand', () => {
  const s = turn(ready, 43);
  s.players[0].discards = tiles([43]);
  s.players[2].hand = tiles([43, 43, ...ready.slice(0, 11)]);
  const w = G.applyRiichi(s, 0, s.drawnTile.id);
  const next = G.resolveAllClaims(w, [{ type: 'pon', playerIndex: 2 }]);
  assert.equal(next.players[0].riichiDiscardId, s.drawnTile.id);
  const markup = html(River, { player: next.players[0], claimed: claimedDiscards(next.players) });
  assert.equal(markup.match(/river-declaration/g).length, 1);
  assert.match(markup, /river-riichi[^>]*><span class="river-claimed">已碰/);
  assert.equal(G.startNewRound(next, 0).players[0].riichiDiscardId, undefined);
});

test('dora discard shows loss, visible copies, alternative and shanten tradeoff', () => {
  const s = turn([17, 18, 19, 21, 22, 23, 24, 25, 31, 32, 33, 51, 51], 14);
  s.doraIndicators = tiles([13, 23]);
  s.players[1].isRiichi = true;
  s.players[1].discards = tiles([14, 23]);
  const advice = getDiscardAdvice(s);
  assert.equal(advice.pick.tile.id, s.drawnTile.id);
  assert.equal(advice.pick.shanten, 0);
  assert.equal(advice.visible, 2);
  assert.deepEqual(advice.pick.effective, [
    { code: 23, visible: 3, left: 1 },
    { code: 26, visible: 0, left: 4 },
  ]);
  assert.equal(advice.pick.outs, 5);
  assert.equal(advice.pick.loss, 1);
  assert.equal(advice.alternative.loss, 0);
  const markup = html(Hint, { advice });
  for (const label of ['4万', '宝牌', '已见', '现物', '向听', '有效进张', '手牌价值'])
    assert.ok(markup.includes(label));
  s.players[0].isRiichi = true;
  assert.equal(getDiscardAdvice(s), null);
});

for (const type of ['ron', 'tsumo']) {
  test(type + ' result reveals the concealed hand, meld, winning tile, score and payments', () => {
    const s = turn(ready.slice(3), 18);
    const group = tiles([53, 53, 53]);
    s.players[0].melds = [{ type: 'pon', tiles: group, calledTile: group[0], calledFrom: 2 }];
    s.lastDiscard = s.drawnTile;
    s.doraIndicators = tiles([52, 17]);
    const gameState = G.applyWin(s, 0, type, type === 'ron' ? 2 : undefined);
    const r = gameState.winResult;
    assert.ok(r.isMangan);
    const markup = html(WinDialog, { gameState });
    const full = markup.split('aria-label="完整和牌"')[1].split('</section>')[0];
    assert.equal(full.match(/class="tile tile-small/g).length, 14);
    assert.match(full, /碰 · 来自西家/);
    assert.ok(full.includes(type === 'ron' ? '荣和牌' : '自摸牌'));
    assert.ok(markup.includes(r.han + '番 ' + r.fu + '符'));
    assert.equal(markup.match(/payment-row/g).length, 4);
  });
}

test('discard confirmation stays disabled until a real tile is selected', () => {
  const gameState = turn(ready, 44);
  const render = (selectedTileId) => html(Actions, { gameState, selectedTileId });
  assert.match(render(undefined), /btn-discard" disabled/);
  assert.match(render('stale-id'), /btn-discard" disabled/);
  assert.match(render(gameState.drawnTile.id), /确认打出 北/);
});
