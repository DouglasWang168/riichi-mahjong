// Paired sweep on a separate training seed range. Production defaults stay immutable outside this process.
import { run, scenarios } from './runner.mjs';
import { comparison, summarize } from './report.mjs';
const { weights } = await import('../src/ai/strategy.ts');
const initial = weights.hard.safety;
try {
  for (const safety of [1, 0.65, 1.35]) {
    weights.hard.safety = safety;
    const r = run({
      name: 'calibrate',
      levels: scenarios.vsMedium,
      seed: 81001,
      count: 4000,
      match: false,
      out: 'reports',
    });
    const row = summarize(r)[0];
    console.log({
      safety,
      win: row.winPct,
      dealIn: row.dealInPct,
      net: row.meanNet,
      ...comparison(r).netPerSample,
    });
  }
} finally {
  weights.hard.safety = initial;
}
