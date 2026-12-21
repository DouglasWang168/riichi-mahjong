import test from 'node:test';
import assert from 'node:assert/strict';
import { G, H, A, useGameStore, createTile, tiles, ready, turn } from './fixtures.mjs';

const S = await import('../src/core/scorer.ts');
const meld = (type, codes) => ({ type, tiles: tiles(codes), calledFrom: 3 });
const other = [11,12,13,14,15,19,23,26,29,31,39,41,44];

test('four owned copies including a kan cannot give tenpai or noten payments', () => {
  const s = turn([18,19,21,22,23,31,32,33,51,51], 44);
  s.players[0].melds = [meld('ankan', [17,17,17,17])];
  assert.deepEqual(G.getRiichiDiscards(s, 0), []);
  s.wall = [];
  s.drawnTile = undefined;
  const result = G.advanceToNextPlayer(s, 0).ryuukyokuResult;
  assert.deepEqual(result.tenpaiPlayers, []);
  assert.deepEqual(result.payments, [0,0,0,0]);
  const p = s.players[0];
  p.hand = tiles([15,16,21,22,23,31,32,33,51,51]);
  assert.deepEqual(H.getTenpaiWaits(p.hand.map(t => t.code), p.melds), [14]);
});

test('head bump follows seat order including wraparound, never human priority', () => {
  for (const from of [1,3]) {
    const s = turn(other, 18, from);
    for (const i of [0,2]) {
      s.players[i].hand = tiles(ready);
      s.players[i].isRiichi = true;
    }
    const w = G.applyDiscard(s, from, s.drawnTile.id);
    useGameStore.setState({ state: w });
    useGameStore.getState().playerRon();
    assert.equal(useGameStore.getState().state.winResult.winner, (from + 1) % 4);
    assert.equal(G.resolveAllClaims(w, [0,2].map(playerIndex => ({ playerIndex, type:'ron' }))).winResult.winner,
      (from + 1) % 4);
  }
});

test('limit scores and integer payments for ron and tsumo', () => {
  for (const [han, base] of [[5,2000],[6,3000],[7,3000],[8,4000],[10,4000],[11,6000],[12,6000],[13,8000]]) {
    const score = S.calculateScore(han, 30, false);
    assert.deepEqual([score.baseScore,score.dealerWin,score.nonDealerRon], [base,base*6,base*4]);
    assert.deepEqual(S.calculatePayments(score,'tsumo',1,undefined,false,0,0,2),
      [-base,4*base,-2*base,-base]);
    assert.deepEqual(S.calculatePayments(score,'ron',1,3,false,1,2),
      [0,4*base+2300,0,-4*base-300]);
  }
});

test('dealer tsumo gets deposits, each player rounds independently', () => {
  assert.deepEqual(S.calculatePayments(S.calculateScore(1,30,true),'tsumo',0,undefined,true,1,2),
    [3800,-600,-600,-600]);
});

test('pinfu ron is 30 fu and tsumo is 20 fu', () => {
  const s = turn([...ready.slice(0,11),25,25], 18);
  const ron = G.applyWin({...s,lastDiscard:s.drawnTile},0,'ron',2).winResult;
  assert.ok(ron.yaku.some(y => y.name === 'pinfu'));
  assert.equal(ron.fu,30);
  assert.equal(G.applyWin(s,0,'tsumo').winResult.fu,20);
});

test('hard CPU chooses a shared safe discard on equal shanten, including riichi', () => {
  const s = turn([11,12,13,21,22,23,31,32,33,51,51,51,14], 26, 3);
  for (const i of [0,1]) {
    s.players[i].isRiichi = true;
    s.players[i].discards = tiles(i ? [26] : [26,14]);
  }
  assert.equal(A.chooseTileToDiscard(s,3),s.drawnTile.id);
  assert.equal(A.chooseRiichiDiscard(s,3),s.drawnTile.id);
});

test('a numeric chi disqualifies all honors, all green and all terminals', () => {
  for (const [codes,win,name] of [
    [[41,41,41,42,42,42,51,51,51,52],52,'tsuiisou'],
    [[32,33,34,36,36,36,52,52,52,38],38,'ryuuiisou'],
    [[19,19,19,21,21,21,39,39,39,31],31,'chinroutou'],
  ]) {
    const s = turn(codes,win);
    s.players[0].melds = [meld('chi',[11,12,13])];
    assert.ok(!G.applyWin(s,0,'tsumo').winResult.yaku.some(y => y.name === name),name);
  }
});

test('stacked yakuman count closed kans, double tanki and ignore dora', () => {
  const s = turn([42,42,42,43,43,43,44,44,44,51],51);
  s.players[0].melds = [meld('ankan',[41,41,41,41])];
  s.doraIndicators = tiles([44]);
  const r = G.applyWin(s,0,'tsumo').winResult;
  assert.deepEqual(r.yaku.map(y=>y.name).sort(),['daisuushii','suuankouTanki','tsuiisou']);
  assert.equal(r.han,65);
  assert.equal(r.payments[0],240000);
});

test('discard furiten uses the whole river and clears after a wait change', () => {
  const s = turn(ready,44);
  s.players[0].discards = tiles([15]);
  s.players[0].isRiichi = true;
  const n = G.applyDiscard(s,0,s.drawnTile.id);
  assert.equal(n.players[0].isFuriten,true);
  assert.equal(G.canWin([...ready,18],n.players[0],'east','ron',n),false);
  assert.equal(G.canWin([...ready,18],n.players[0],'east','tsumo',n),true);
  const changed = turn(ready,19);
  changed.players[0].discards = tiles([15]);
  changed.players[0].isFuriten = true;
  changed.players[0].furitenTiles = [15];
  const next = G.applyDiscard(changed,0,changed.players[0].hand[3].id);
  assert.equal(next.players[0].isFuriten,false);
  assert.deepEqual(next.players[0].furitenTiles,[]);
});

test('passing ron lasts until next draw, or the entire hand after riichi', () => {
  for (const riichi of [true,false]) {
    const s = turn(other,18,1);
    const h = [...ready.slice(0,11),25,25];
    s.players[0].hand = tiles(h);
    s.players[0].isRiichi = riichi;
    const w = G.applyDiscard(s,1,s.drawnTile.id);
    assert.ok(w.pendingActions[0].some(a => a.type === 'ron'));
    const n = G.resolveAllClaims(w,[{type:'skip',playerIndex:0}]);
    assert.equal(G.canWin([...h,15],n.players[0],'east','ron',n),false);
    const next = G.advanceToNextPlayer(n,3);
    assert.equal(G.canWin([...h,15],next.players[0],'east','ron',next),!riichi);
    assert.equal(G.canWin([...h,15],next.players[0],'east','tsumo',next),true);
  }
});

test('passing a complete shape without yaku still causes temporary furiten', () => {
  const s = turn(other,18,1);
  s.players[0].hand = tiles(ready);
  const n = G.applyDiscard(s,1,s.drawnTile.id);
  assert.equal(n.players[0].isTempFuriten,true);
});

test('ippatsu covers ordinary discards and the first draw only', () => {
  const s = turn(ready,44);
  s.wall = tiles([42,43,52,18,53,41]);
  let n = G.applyRiichi(s,0,s.drawnTile.id);
  for (const i of [1,2,3]) {
    n = G.applyDiscard(n,i,n.drawnTile.id);
    assert.equal(n.players[0].ippatsuAvailable,true);
  }
  assert.ok(G.applyWin(n,0,'tsumo').winResult.yaku.some(y=>y.name==='ippatsu'));
  assert.equal(G.applyDiscard(n,0,n.drawnTile.id).players[0].ippatsuAvailable,false);
});

test('a completed closed kan cancels ippatsu and replenishes the dead wall', () => {
  const s = turn([41,41,41,...ready.slice(3)],41);
  s.players[1].ippatsuAvailable = true;
  const n = G.applyAnkan(s,0,41);
  assert.equal(n.players[1].ippatsuAvailable,false);
  assert.equal(n.wall.length,s.wall.length-1);
  assert.ok(!n.deadWall.some(t=>t.id===n.drawnTile.id));
});

test('passing chankan completes the upgrade and returns the replacement draw to the caller', () => {
  const s = turn(other.slice(3),18,1);
  s.players[1].melds = [meld('pon',[18,18,18])];
  s.players[0].hand = tiles(ready);
  s.players[0].isRiichi = true;
  s.players[0].ippatsuAvailable = true;
  const w = G.applyKakan(s,1,18);
  assert.equal(w.phase,'discard_wait');
  const n = G.resolveAllClaims(w,[{type:'skip',playerIndex:0}]);
  assert.equal(n.currentPlayerIndex,1);
  assert.equal(n.isKanDraw,true);
  assert.equal(n.chankanTile,undefined);
  assert.equal(n.players[0].ippatsuAvailable,false);
});

test('same hand chooses ryanpeiko over seven pairs and keeps matching fu', () => {
  const s = turn([11,11,12,12,13,13,24,24,25,25,26,26,38],38);
  const r = G.applyWin(s,0,'tsumo').winResult;
  assert.ok(r.yaku.some(y=>y.name==='ryanpeiko'));
  assert.ok(!r.yaku.some(y=>y.name==='chiitoitsu'));
  assert.equal(r.fu,30);
});

test('shanpon ron does not give suuankou and the winning triplet is open for fu', () => {
  const s = turn([12,12,12,24,24,24,33,33,33,36,36,44,44],36);
  s.lastDiscard = s.drawnTile;
  const r = G.applyWin(s,0,'ron',1).winResult;
  assert.deepEqual(r.yaku.map(y=>y.name).sort(),['sanankou','toitoi']);
  assert.equal(r.fu,50);
  assert.ok(G.applyWin(s,0,'tsumo').winResult.yaku.some(y=>y.name==='suuankou'));
});

test('duplicate indicators count twice and ura count follows kan, not riichi players', () => {
  const s = turn(ready,18);
  s.players[0].isRiichi = true;
  s.doraIndicators = tiles([53,53]);
  s.deadWall[1] = createTile(17);
  s.deadWall[3] = createTile(17);
  s.players[0].hand.find(t=>t.code===35).isAka = true;
  const r = G.applyWin(s,0,'tsumo').winResult;
  assert.equal(r.doraCount,5);
  assert.equal(r.uraDoraCount,2);
  assert.equal(r.uraDoraIndicators.length,2);
  s.players[0].isRiichi = false;
  assert.deepEqual(G.applyWin(s,0,'tsumo').winResult.uraDoraIndicators,[]);
});

test('honba advances once on exhaustive draws regardless of dealer tenpai', () => {
  for (const tenpai of [true,false]) {
    const s = turn(tenpai ? ready : other,44);
    s.honba = 2;
    s.wall = [];
    s.drawnTile = undefined;
    const n = G.proceedToNextRound(G.advanceToNextPlayer(s,3));
    assert.equal(n.honba,3);
    assert.equal(n.currentPlayerIndex,tenpai ? 0 : 1);
  }
});

test('ron on a declaration cancels just that deposit and awards prior sticks', () => {
  const s = turn([11,12,13,21,22,23,31,32,33,41,41,42,42],18,1);
  s.riichiSticks = 1;
  s.players[0].hand = tiles([...ready.slice(0,11),25,25]);
  const w = G.applyRiichi(s,1,s.drawnTile.id);
  const n = G.resolveAllClaims(w,[{type:'ron',playerIndex:0}]);
  assert.equal(n.players[1].isRiichi,false);
  assert.equal(n.players[1].score,25000+n.winResult.payments[1]);
  assert.equal(n.winResult.payments.reduce((a,b)=>a+b,0),1000);
  assert.equal(n.riichiSticks,0);
});

test('ordinary discard can deal into ippatsu, pon cancels it', () => {
  const s = turn(ready,44);
  s.wall = tiles([18,43,52,41,53]);
  const n = G.applyRiichi(s,0,s.drawnTile.id);
  const w = G.applyDiscard(n,1,n.drawnTile.id);
  const result = G.resolveAllClaims(w,[{type:'ron',playerIndex:0}]).winResult;
  assert.ok(result.yaku.some(y=>y.name==='ippatsu'));
  s.players[2].hand = tiles([44,44,...other.slice(0,11)]);
  const call = G.applyRiichi(s,0,s.drawnTile.id);
  const afterPon = G.resolveAllClaims(call,[{type:'pon',playerIndex:2}]);
  assert.equal(afterPon.players[0].ippatsuAvailable,false);
});

test('three ron claims abort the hand and repeat the dealer', () => {
  const s = turn(other,18,3);
  for (const p of s.players.slice(0,3)) {
    p.hand = tiles([...ready.slice(0,11),25+p.id,25+p.id]);
  }
  const w = G.applyDiscard(s,3,s.drawnTile.id);
  const n = G.resolveAllClaims(w,[0,1,2].map(playerIndex=>({playerIndex,type:'ron'})));
  assert.equal(n.ryuukyokuResult.type,'sanchahou');
  assert.equal(G.proceedToNextRound(n).currentPlayerIndex,0);
});

test('hard CPU uses only public information to choose a safe tile', () => {
  const s = turn([12,13,16,21,22,24,27,29,31,32,33,51,53],39,3);
  const all = [...s.players[3].hand,s.drawnTile];
  const choices = all.filter(t=>H.calculateShanten(all.filter(o=>o!==t).map(o=>o.code))===3);
  assert.ok(choices.length>1);
  const safe = choices.at(-1);
  s.players[0].isRiichi = true;
  s.players[0].discards = [createTile(safe.code)];
  assert.equal(A.chooseTileToDiscard(s,3),safe.id);
  s.players[0].hand = tiles(other);
  s.wall.reverse();
  assert.equal(A.chooseTileToDiscard(s,3),safe.id);
});
