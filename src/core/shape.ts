// Suit-local shanten DP. Each frontier stores the most incomplete groups
// for each (number of complete groups, pair used) combination.
import { codeToIdx, idxToCode, isTerminalOrHonor } from './tiles';

const powers = Array.from({ length: 9 }, (_, i) => 5 ** i);
const codes = Array.from({ length: 34 }, (_, i) => idxToCode(i));
const orphan = codes.map(isTerminalOrHonor);
const suits = codes.map((_, i) => Math.floor(i / 9));
const units = codes.map((_, i) => powers[i % 9]);

interface Frontier {
  id: number;
  blocks: number[];
  merged: Frontier[];
  shanten: number[];
}

const unique = new Map<string, Frontier>();

function frontier(blocks: number[]): Frontier {
  const key = blocks.join(',');
  let f = unique.get(key);
  if (!f) {
    const shanten = [0, 2, 4, 6, 8];
    for (let k = 0; k < 10; k++) {
      if (blocks[k] < 0) continue;
      const complete = k >> 1;
      for (let n = complete; n <= 4; n++) {
        const left = n - complete;
        shanten[n] = Math.min(shanten[n], 2 * left - Math.min(blocks[k], left) - (k & 1));
      }
    }
    f = { id: unique.size, blocks, merged: [], shanten };
    unique.set(key, f);
  }
  return f;
}

function merge(a: Frontier, b: Frontier): Frontier {
  const cached = a.merged[b.id];
  if (cached) return cached;
  const blocks = Array(10).fill(-1);
  for (let i = 0; i < 10; i++) {
    if (a.blocks[i] < 0) continue;
    for (let j = 0; i + j < 10; j++) {
      if (i & j & 1 || b.blocks[j] < 0) continue;
      blocks[i + j] = Math.max(blocks[i + j], a.blocks[i] + b.blocks[j]);
    }
  }
  const result = frontier(blocks);
  a.merged[b.id] = b.merged[a.id] = result;
  return result;
}

const empty = frontier([0, -1, -1, -1, -1, -1, -1, -1, -1, -1]);
const tables = [new Map([[0, empty]]), new Map([[0, empty]])];

// Base five encodes 0..4 copies per rank. Honors have no sequences.
function lookup(key: number, honors: boolean): Frontier {
  const table = tables[honors ? 1 : 0];
  const cached = table.get(key);
  if (cached) return cached;
  let unit = 1;
  while (Math.floor(key / unit) % 5 === 0) unit *= 5;
  const rest = Math.floor(key / unit);
  const copies = rest % 5;
  const blocks = lookup(key - unit * copies, honors).blocks.slice();
  function extend(remove: number, add: number, incomplete: number) {
    const sub = lookup(key - unit * remove, honors).blocks;
    for (let i = 0; i + add < 10; i++) {
      if (sub[i] < 0 || (add === 1 && i & 1)) continue;
      blocks[i + add] = Math.max(blocks[i + add], sub[i] + incomplete);
    }
  }
  if (copies >= 3) extend(3, 2, 0);
  if (copies >= 2) {
    extend(2, 1, 0);
    extend(2, 0, 1);
  }
  if (!honors) {
    const next = Math.floor(rest / 5) % 5;
    const gap = Math.floor(rest / 25) % 5;
    if (next) extend(6, 0, 1);
    if (gap) extend(26, 0, 1);
    if (next && gap) extend(31, 2, 0);
  }
  const result = frontier(blocks);
  table.set(key, result);
  return result;
}

/** Mutable only within one decision. Reuses three unchanged suits per draw. */
export class Shape {
  counts = new Int8Array(34);
  private keys = [0, 0, 0, 0];
  private parts = [empty, empty, empty, empty];
  private distinct = 0;
  private pairs = 0;
  private terminals = 0;
  private terminalPairs = 0;
  private groups: number;

  constructor(hand: number[], groups: number) {
    this.groups = groups;
    for (const code of hand) this.change(codeToIdx(code), 1);
  }

  change(i: number, delta: 1 | -1) {
    const n = this.counts[i];
    const prev = delta === 1 ? n : n - 1;
    if (prev === 0) {
      this.distinct += delta;
      if (orphan[i]) this.terminals += delta;
    } else if (prev === 1) {
      this.pairs += delta;
      if (orphan[i]) this.terminalPairs += delta;
    }
    this.counts[i] += delta;
    const suit = suits[i];
    this.keys[suit] += units[i] * delta;
    this.parts[suit] = lookup(this.keys[suit], suit === 3);
  }

  value(): number {
    const p = this.parts;
    const normal = merge(merge(p[0], p[1]), merge(p[2], p[3])).shanten[4 - this.groups];
    if (this.groups) return normal;
    return Math.min(
      normal,
      6 - this.pairs + Math.max(0, 7 - this.distinct),
      13 - this.terminals - Number(this.terminalPairs > 0),
    );
  }

  afterDraw(i: number): number {
    const s = suits[i];
    const p = this.parts;
    const part = lookup(this.keys[s] + units[i], s === 3);
    const normal = merge(merge(part, p[s ^ 1]), merge(p[s ^ 2], p[s ^ 3])).shanten[4 - this.groups];
    if (this.groups) return normal;
    const n = this.counts[i];
    return Math.min(
      normal,
      6 - this.pairs - Number(n === 1) + Math.max(0, 7 - this.distinct - Number(n === 0)),
      13 -
        this.terminals -
        Number(orphan[i] && n === 0) -
        Number(this.terminalPairs > 0 || (orphan[i] && n === 1)),
    );
  }
}
