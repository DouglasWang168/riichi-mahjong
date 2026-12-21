import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const round = (n) => Number(n.toFixed(3));
const average = (n, d) => (d ? round(n / d) : null);
const pct = (n, d) => average(100 * n, d);

export function summarize({ name, levels, seats }) {
  return seats.map((r, i) => ({
    scenario: name,
    player: i + 1,
    level: levels[i],
    hands: r.hands,
    winPct: pct(r.wins, r.hands),
    dealInPct: pct(r.losses, r.hands),
    tsumoPctOfWins: pct(r.tsumo, r.wins),
    riichiPct: pct(r.riichi, r.hands),
    openPct: pct(r.calls, r.hands),
    drawPct: pct(r.draws, r.hands),
    tenpaiPct: pct(r.tenpai, r.hands),
    meanWin: average(r.winPoints, r.wins),
    meanTurn: average(r.winTurns, r.wins),
    meanNet: average(r.net, r.hands),
    matches: r.matches,
    meanRank: average(
      r.ranks.reduce((sum, n, i) => sum + (i + 1) * n, 0),
      r.matches,
    ),
    firstPct: pct(r.ranks[0], r.matches),
    lastPct: pct(r.ranks[3], r.matches),
  }));
}

// The four rotations of the same seed are correlated. Use seed blocks, not
// individual seats, as independent samples for an approximate 95% interval.
function interval(blocks, metric) {
  const diffs = blocks.map((b) => b[0][metric] - (b[1][metric] + b[2][metric] + b[3][metric]) / 3);
  const n = diffs.length;
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const variance = diffs.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1);
  const radius = 1.96 * Math.sqrt(variance / n);
  return { delta: round(mean), ci95: n >= 30 ? [round(mean - radius), round(mean + radius)] : null };
}

export function comparison(result) {
  const { levels, blocks, count, match } = result;
  if (count % 4 || levels[0] === levels[1] || new Set(levels.slice(1)).size !== 1) return null;
  return {
    scenario: result.name,
    independentSeeds: blocks.length,
    netPerSample: interval(blocks, 0),
    rank: match ? interval(blocks, 1) : null,
  };
}

export function report(out, results) {
  const rows = results.flatMap(summarize);
  const comparisons = results.map(comparison).filter(Boolean);
  const runs = results.map(({ name, seed, levels, count, match, seats }) => ({
    name,
    seed,
    levels,
    count,
    match,
    completedHands: seats[0].hands,
    unclaimedSticks: -seats.reduce((n, r) => n + r.net, 0) / 1000,
  }));
  const summary = { runs, rows, comparisons };
  writeFileSync(join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  const labels = Object.keys(rows[0]);
  writeFileSync(
    join(out, 'statistics.csv'),
    [labels.join(','), ...rows.map((r) => Object.values(r).join(','))].join('\n') + '\n',
  );
  const headings = [
    '组别',
    '席位编号',
    '难度',
    '局数',
    '和牌 %',
    '放铳 %',
    '自摸占和牌 %',
    '立直 %',
    '副露 %',
    '流局 %',
    '终局听牌 %',
    '平均和牌收入',
    '平均和牌巡',
    '局均净点',
    '半庄数',
    '平均顺位',
    '一位 %',
    '四位 %',
  ];
  const html = `<!doctype html><html lang="zh"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>日麻 AI 对照实验</title>
<style>body{font:15px system-ui;background:#f5f6f3;color:#183d34;padding:2vw}
table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums;background:white}
td,th{padding:10px;text-align:right;border-bottom:1px solid #dde7e0}th{background:#164939;color:white}
tr:hover{background:#e8f3ed}div{overflow-x:auto}p{line-height:1.8}strong{color:#8a4710}</style>
<h1>日麻 AI 对照实验</h1><p>种子 ${runs[0].seed} · 共 ${runs.reduce((n, r) => n + r.completedHands, 0)} 局 ·
${rows.reduce((n, r) => n + r.matches, 0) / 4} 个半庄</p>
<div><table><thead><tr>${headings.map((h) => '<th>' + h + '</th>').join('')}</tr></thead>
<tbody>${rows
    .map(
      (r) =>
        '<tr>' +
        Object.values(r)
          .map((x) => '<td>' + (x ?? '—') + '</td>')
          .join('') +
        '</tr>',
    )
    .join('')}</tbody></table></div>
<h2>同牌山对比</h2>
<p>首位策略减去另外三位的平均值。净点差为正、顺位差为负表示首位策略表现更好。括号为按牌山分组的近似 95% 置信区间。</p>
${comparisons.map((c) => '<p><strong>' + c.scenario + '</strong> · ' + c.independentSeeds + ' 个种子 · 每场净点差 ' + format(c.netPerSample) + (c.rank ? ' · 顺位差 ' + format(c.rank) : '') + '</p>').join('')}
<p>单局与半庄分别统计。未结算的立直棒会降低单局净点总和。自摸率以和牌为分母，和牌收入含本场及供托。</p></html>`;
  writeFileSync(join(out, 'comparison.html'), html);
  return summary;
}

function format(x) {
  return x.delta + (x.ci95 ? ' (' + x.ci95.join(', ') + ')' : ' (样本不足)');
}
