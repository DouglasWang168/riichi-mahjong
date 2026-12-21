import './register.mjs';
const G = await import('../src/core/gameEngine.ts');
const A = await import('../src/ai/cpuPlayer.ts');
const H = await import('../src/core/handAnalyzer.ts');

export function randomFor(seed) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let z = Math.imul(x ^ (x >>> 15), x | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

function check(ok, reason) {
  if (!ok) throw new Error(reason);
}

// Physical tiles are immutable; a called discard remains in the river for furiten.
// Index the original wall once and check every transition without allocating Sets.
export function verifier(s) {
  const originals = [...s.wall, ...s.deadWall, ...s.players.flatMap((p) => p.hand), s.drawnTile];
  const byCode = new Map();
  const index = new Map();
  for (const t of originals) {
    byCode.set(t.code, (byCode.get(t.code) ?? 0) + 1);
    index.set(t.id, index.size);
  }
  check(
    index.size === 136 && byCode.size === 34 && [...byCode.values()].every((n) => n === 4),
    'invalid deal',
  );
  const marks = new Uint32Array(136);
  let step = 0,
    total = 0;
  function visit(t) {
    const i = index.get(t.id);
    check(i !== undefined && originals[i].code === t.code && marks[i] !== step, 'duplicate or foreign tile');
    marks[i] = step;
    total++;
  }
  return (state) => {
    step++;
    total = 0;
    state.wall.forEach(visit);
    state.deadWall.forEach(visit);
    if (state.drawnTile) visit(state.drawnTile);
    let points = state.riichiSticks * 1000;
    for (const p of state.players) {
      p.hand.forEach(visit);
      p.discards.forEach(visit);
      for (const m of p.melds) {
        for (const t of m.tiles) if (t.id !== m.calledTile?.id) visit(t);
      }
      check(p.score % 100 === 0, 'non-integral score');
      points += p.score;
    }
    check(points === 100000, 'score or deposit conservation');
    check(total === 136 && state.deadWall.length === 14, 'lost tile or invalid dead wall');
  };
}

function step(s, log) {
  const i = s.currentPlayerIndex;
  if (s.phase === 'discard_wait') {
    const claims = [];
    for (const p of s.players) {
      if (!s.waitingForPlayers[p.id]) continue;
      const c = A.decideCPUClaim(s, p.id, s.lastDiscard.code, s.lastDiscardPlayer);
      claims.push(c);
      const legal = s.pendingActions[p.id].find((a) => a.type === c.type);
      check(
        legal && (c.type !== 'chi' || legal.chiCombos.some((pair) => pair.join() === c.combo.join())),
        'illegal claim',
      );
      if (c.type === 'ron') {
        check(!p.isFuriten && !p.isTempFuriten && !p.isRiichiFuriten, 'furiten ron');
        check(
          G.canWin(
            [...p.hand.map((t) => t.code), s.lastDiscard.code],
            p,
            s.roundWind,
            'ron',
            s,
            s.lastDiscardPlayer,
          ),
          'invalid ron',
        );
      }
    }
    log.push(claims);
    return G.resolveAllClaims(s, claims);
  }
  check(s.phase === 'player_turn' || s.phase === 'meld_discard', 'unexpected turn');
  const d = A.decideCPUTurn(s, i);
  const tile =
    d.tileId &&
    (s.drawnTile?.id === d.tileId ? s.drawnTile : s.players[i].hand.find((t) => t.id === d.tileId));
  log.push([i, d.action, tile?.code ?? d.tileCode, s.drawnTile?.code]);
  check(
    s.availableActions.some(
      (a) =>
        a.type === d.action &&
        (d.action !== 'riichi' || a.tile.id === d.tileId) &&
        (!d.action.endsWith('kan') || a.tile.code === d.tileCode),
    ),
    'illegal turn action',
  );
  switch (d.action) {
    case 'tsumo':
      return G.applyWin(s, i, 'tsumo');
    case 'riichi':
      return G.applyRiichi(s, i, d.tileId);
    case 'ankan':
      return G.applyAnkan(s, i, d.tileCode);
    case 'kakan':
      return G.applyKakan(s, i, d.tileCode);
    case 'discard':
      check(tile && (!s.players[i].isRiichi || tile.id === s.drawnTile?.id), 'illegal discard');
      return G.applyDiscard(s, i, d.tileId);
    default:
      throw new Error('unknown action');
  }
}

export function stats() {
  return {
    hands: 0,
    wins: 0,
    losses: 0,
    tsumo: 0,
    riichi: 0,
    calls: 0,
    draws: 0,
    tenpai: 0,
    winPoints: 0,
    winTurns: 0,
    net: 0,
    matches: 0,
    ranks: [0, 0, 0, 0],
  };
}

function record(s, start, seats) {
  const w = s.winResult;
  if (w) check(w.yaku.length && w.yaku.some((y) => y.han > 0 || y.isYakuman), 'win without yaku');
  for (const p of s.players) {
    const r = seats[p.id];
    r.hands++;
    r.riichi += Number(p.isRiichi);
    r.calls += Number(p.melds.some((m) => m.type !== 'ankan'));
    r.draws += Number(!w);
    r.losses += Number(w?.loser === p.id);
    r.net += p.score - start[p.id];
    if (p.id === w?.winner) {
      r.wins++;
      r.tsumo += Number(w.winType === 'tsumo');
      r.winPoints += w.payments[p.id];
      r.winTurns += p.discards.length + 1;
      r.tenpai++;
    } else if (
      H.getTenpaiWaits(
        p.hand.map((t) => t.code),
        p.melds,
      ).length
    )
      r.tenpai++;
  }
}

// One deterministic sample is either a single hand or a full East/South match.
export function play(seed, levels, match = false, rotation = 0, dealer = 0) {
  const random = randomFor(seed);
  const initial = G.createInitialState();
  const seats = levels.map(stats);
  for (const p of initial.players) {
    p.isHuman = false;
    p.difficulty = levels[(p.id - rotation + 4) % 4];
  }
  let s = G.startNewRound(initial, match ? 0 : dealer, random);
  let log = [],
    hand = 0;
  try {
    while (s.phase !== 'game_over') {
      check(++hand <= 128, 'match did not terminate');
      const verify = verifier(s);
      verify(s);
      const start = s.players.map((p) => p.score);
      log = [];
      while (!s.winResult && !s.ryuukyokuResult) {
        check(log.length < 350, 'action limit exceeded');
        const next = step(s, log);
        check(next !== s, 'stalled');
        s = next;
        verify(s);
      }
      record(s, start, seats);
      if (!match) break;
      s = G.proceedToNextRound(s, random);
    }
    // At the end of a match only, credit unclaimed sticks to first place.
    if (match) {
      const order = [...s.players].sort((a, b) => b.score - a.score || a.id - b.id);
      seats[order[0].id].net += s.riichiSticks * 1000;
      order.forEach((p, i) => {
        seats[p.id].matches++;
        seats[p.id].ranks[i]++;
      });
    }
    return levels.map((_, i) => seats[(i + rotation) % 4]);
  } catch (error) {
    error.replay = { seed, levels, match, rotation, dealer, hand, log, state: s };
    throw error;
  }
}
