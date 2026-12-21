import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { play, randomFor, verifier } from '../scripts/engine.mjs';
import { run, scenarios } from '../scripts/runner.mjs';
import { comparison, report } from '../scripts/report.mjs';
import { experiment } from '../scripts/jobs.mjs';
import { G } from './fixtures.mjs';

const directory = () => mkdtempSync(join(tmpdir(), 'riichi-test-'));

test('repeatable seeded AI games do not rely on global random or ID sequence', () => {
  const a = play(907, scenarios.vsMedium);
  play(42, scenarios.easy);
  assert.deepEqual(play(907, scenarios.vsMedium), a);
  assert.equal(a.reduce((n, r) => n + r.wins, 0) + a[0].draws, 1);
  assert.equal(
    a.reduce((n, r) => n + r.losses + r.tsumo, 0),
    1 - a[0].draws,
  );
});

test('verifier rejects missing or duplicated tiles and nonconserved or fractional scores', () => {
  const s = G.startNewRound(G.createInitialState(), 0, randomFor(10));
  const verify = verifier(s);
  verify(s);
  const missing = structuredClone(s);
  missing.wall.pop();
  assert.throws(() => verify(missing), /lost tile/);
  const duplicate = structuredClone(s);
  duplicate.wall[0] = duplicate.wall[1];
  assert.throws(() => verify(duplicate), /duplicate/);
  const scores = structuredClone(s);
  scores.players[1].score -= 1000;
  assert.throws(() => verify(scores), /conservation/);
  scores.riichiSticks++;
  verify(scores);
  scores.players[1].score += 0.5;
  assert.throws(() => verify(scores), /integral/);
});

test('complete East/South matches have four ranks and settle outstanding deposits', () => {
  const r = play(42, scenarios.vsEasy, true, 2);
  assert.equal(
    r.reduce((n, t) => n + t.net, 0),
    0,
  );
  assert.ok(r.every((t) => t.hands === r[0].hands && t.hands >= 8 && t.matches === 1));
  for (const rank of [0, 1, 2, 3])
    assert.equal(
      r.reduce((n, t) => n + t.ranks[rank], 0),
      1,
    );
});

test('four seat rotations share a seed and are one confidence block', () => {
  const options = {
    levels: scenarios.vsMedium,
    seed: 200,
    count: 4,
    match: false,
    name: 'check',
    out: directory(),
  };
  const r = run(options);
  const values = [0, 1, 2, 3].map((k) => play(200, options.levels, false, k)[0].net);
  assert.equal(
    r.seats[0].net,
    values.reduce((x, y) => x + y, 0),
  );
  assert.equal(comparison(r).independentSeeds, 1);
  assert.equal(comparison(r).netPerSample.ci95, null);
  assert.equal(comparison(run({ ...options, count: 3 })), null);
});

test('batch jobs write reproducible JSON, CSV and offline HTML', async () => {
  const out = directory();
  const results = await experiment({ seed: 21, rounds: 4, matches: 0, workers: 2, suite: true, out });
  const summary = report(out, results);
  assert.equal(summary.runs.length, 5);
  assert.equal(summary.rows.length, 20);
  assert.equal(summary.comparisons.length, 2);
  assert.equal(JSON.parse(readFileSync(join(out, 'summary.json'))).rows.length, 20);
  assert.equal(readFileSync(join(out, 'statistics.csv'), 'utf8').trim().split('\n').length, 21);
  assert.match(readFileSync(join(out, 'comparison.html'), 'utf8'), /20 局/);
});
