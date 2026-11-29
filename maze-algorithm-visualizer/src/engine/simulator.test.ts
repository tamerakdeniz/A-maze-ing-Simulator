import { describe, it, expect } from 'vitest';
import { defaultDraft, validate, parseConfig, exportConfig, integer, type Config } from './config';
import {
  simulate,
  directions,
  neighbors,
  openSquares,
  metrics,
  serialize,
  patternCandidates,
} from './simulator';
import { History, apply, initialState } from './history';
function finished(c: Config) {
  const t = simulate(c),
    h = new History(t);
  return { t, s: h.seek(t.events.length - 1) };
}
function shortest(c: Config, grid: number[]) {
  const dist = new Map([[c.entry, 0]]),
    q = [c.entry];
  for (let i = 0; i < q.length; i++) {
    const a = q[i];
    if (a === c.exit) return dist.get(a);
    const x = a % c.width,
      y = Math.floor(a / c.width);
    for (const [dx, dy, wall] of directions) {
      const nx = x + dx,
        ny = y + dy,
        b = ny * c.width + nx;
      if (
        nx >= 0 &&
        nx < c.width &&
        ny >= 0 &&
        ny < c.height &&
        !(grid[a] & wall) &&
        !dist.has(b)
      ) {
        dist.set(b, dist.get(a)! + 1);
        q.push(b);
      }
    }
  }
  return -1;
}
describe('faithful generation invariants', () => {
  for (const perfect of [true, false])
    for (const [w, h] of [
      [4, 4],
      [9, 7],
      [16, 12],
      [25, 25],
    ])
      for (const seed of ['0', '42', '-7'])
        it(`${w}x${h}, perfect=${perfect}, seed=${seed}`, () => {
          const c = validate({
            ...defaultDraft,
            WIDTH: String(w),
            HEIGHT: String(h),
            EXIT: `${w - 1},${h - 1}`,
            PERFECT: String(perfect),
            SEED: seed,
          });
          const { s, t } = finished(c);
          expect(s.error).toBe('');
          expect(s.complete).toBe(true);
          const p = new Set(s.pattern);
          for (let a = 0; a < s.grid.length; a++) {
            const x = a % w,
              y = Math.floor(a / w);
            if (x === 0) expect(s.grid[a] & 8).toBe(8);
            if (y === 0) expect(s.grid[a] & 1).toBe(1);
            if (x === w - 1) expect(s.grid[a] & 2).toBe(2);
            if (y === h - 1) expect(s.grid[a] & 4).toBe(4);
            if (x < w - 1) expect(Boolean(s.grid[a] & 2)).toBe(Boolean(s.grid[a + 1] & 8));
            if (y < h - 1) expect(Boolean(s.grid[a] & 4)).toBe(Boolean(s.grid[a + w] & 1));
            if (p.has(a)) expect(s.grid[a]).toBe(15);
          }
          const m = metrics(s, c);
          expect(m.components).toBe(1);
          expect(m.visited).toBe(m.traversable);
          expect(m.cycles).toBe(perfect ? 0 : m.cycles);
          if (!perfect) {
            expect(m.cycles).toBeGreaterThanOrEqual(2);
            expect(m.avoidable).toBeLessThanOrEqual(2);
          }
          expect(openSquares(s.grid, c)).toHaveLength(0);
          const reachable = new Set([c.entry]),
            q = [c.entry];
          for (let i = 0; i < q.length; i++)
            for (const [b, d] of neighbors(q[i], c, p))
              if (!(s.grid[q[i]] & directions[d][2]) && !reachable.has(b)) {
                reachable.add(b);
                q.push(b);
              }
          expect(reachable.size).toBe(w * h - p.size);
          expect(s.path.length).toBe(shortest(c, s.grid));
          let a = c.entry;
          for (const letter of s.path) {
            const d = directions.findIndex((v) => v[4] === letter);
            expect(s.grid[a] & directions[d][2]).toBe(0);
            a += directions[d][0] + directions[d][1] * w;
            expect(p.has(a)).toBe(false);
          }
          expect(a).toBe(c.exit);
          const bfs = t.events.filter((e) => e.stage === 'BFS search');
          expect(bfs.flatMap((e) => e.patches).some((p) => p.key === 'grid')).toBe(false);
        });
  it('is deterministic across complete event histories', () => {
    const c = validate(defaultDraft);
    expect(simulate(c)).toEqual(simulate(c));
  });
  it('restores every single event exactly in both directions', () => {
    const t = simulate(
      validate({ ...defaultDraft, WIDTH: '4', HEIGHT: '4', EXIT: '3,3', PERFECT: 'False' }),
    );
    const s = initialState(t.size);
    for (const e of t.events) {
      const before = structuredClone(s);
      apply(s, e);
      const after = structuredClone(s);
      apply(s, e, false);
      expect(s).toEqual(before);
      apply(s, e);
      expect(s).toEqual(after);
    }
    const h = new History(t);
    const final = structuredClone(h.seek(t.events.length - 1));
    expect(h.seek(-1)).toEqual(initialState(t.size));
    expect(h.seek(t.events.length - 1)).toEqual(final);
    for (const n of [10, 200, 20, t.events.length - 5, 0]) {
      const clean = new History(t);
      expect(h.seek(n)).toEqual(clean.seek(n));
    }
  });
  it('counts components before using E − V + C', () => {
    const c = validate(defaultDraft),
      s = initialState(c.width * c.height);
    expect(metrics(s, c).cycles).toBe(0);
    expect(metrics(s, c).components).toBe(c.width * c.height);
  });
  it('serializes exact rows, footer, uppercase hex and final newline', () => {
    const c = validate(defaultDraft),
      { s } = finished(c);
    expect(s.output).toBe(serialize(s, c));
    const lines = s.output.split('\n');
    expect(lines).toHaveLength(c.height + 5);
    expect(lines.slice(0, c.height).every((l) => /^[0-9A-F]{16}$/.test(l))).toBe(true);
    expect(lines.slice(c.height)).toEqual(['', '0,0', '15,11', s.path, '']);
  });
  it('uses stable nearest-origin pattern ordering and reserves the centre only in non-perfect mode', () => {
    const c = validate({ ...defaultDraft, WIDTH: '9', HEIGHT: '7', EXIT: '8,6' });
    expect(patternCandidates(c)).toHaveLength(1);
    const perfect = finished(c);
    expect(perfect.s.pattern).toHaveLength(20);
    const conflict = finished({ ...c, entry: 10 });
    expect(conflict.s.error).toContain('conflicts');
    const larger = { ...c, width: 10, height: 8, exit: 79 };
    const a = finished(larger),
      b = finished({ ...larger, perfect: false });
    expect(a.s.pattern).not.toEqual(b.s.pattern);
    expect(b.s.pattern).not.toContain(45);
  });
  it('enforces the 100-attempt limit when a supplied graph cannot meet loop constraints', () => {
    // Fault injection below config validation: a line has no possible cycles.
    // This tests exhaustion independently of the UI's rejection of this input.
    const c = { ...validate(defaultDraft), width: 1, height: 3, entry: 0, exit: 2, perfect: false };
    const { t, s } = finished(c);
    expect(s.complete).toBe(false);
    expect(s.attempt).toBe(100);
    expect(s.error).toBe('cannot build a playable board with these parameters');
    expect(t.events.filter((e) => e.op === 'initialize')).toHaveLength(100);
    expect(t.events.filter((e) => e.op === 'retry')).toHaveLength(100);
    expect(t.events.filter((e) => e.op === 'fallback')).toHaveLength(100);
    expect(t.events.some((e) => e.stage === 'BFS search')).toBe(false);
    const history = new History(t);
    history.seek(t.events.length - 1);
    expect(history.seek(-1)).toEqual(initialState(t.size));
  });
  it('detects a fully open 3×3 window and clears it when the shared wall is restored', () => {
    const c = { ...validate(defaultDraft), width: 3, height: 3, exit: 8 };
    const grid = [9, 1, 3, 8, 0, 2, 12, 4, 6];
    expect(openSquares(grid, c, 4)).toEqual([[0, 1, 2, 3, 4, 5, 6, 7, 8]]);
    grid[4] |= 2;
    grid[5] |= 8;
    expect(openSquares(grid, c, 4)).toHaveLength(0);
    grid[4] &= ~2;
    grid[5] &= ~8;
    expect(openSquares(grid, c, 4)).toHaveLength(1);
  });
});
describe('configuration', () => {
  it('round trips and accepts full-line comments and Python-style integer seeds', () => {
    expect(parseConfig(exportConfig(defaultDraft))).toEqual(defaultDraft);
    expect(integer(' -9_223_372_036_854_775_809 ')).toBe(-9223372036854775809n);
    expect(validate({ ...defaultDraft, SEED: '+0_42' }).seed).toBe('42');
  });
  for (const [name, text] of [
    ['duplicate', 'WIDTH=2\nWIDTH=3'],
    ['unknown', 'FOO=1'],
    ['empty', 'WIDTH='],
    ['syntax', 'WIDTH'],
    ['missing', 'WIDTH=2'],
  ])
    it(`rejects ${name}`, () => expect(() => parseConfig(text)).toThrow());
  for (const change of [
    { WIDTH: '0' },
    { WIDTH: '1000', HEIGHT: '1001' },
    { WIDTH: '26', HEIGHT: '26' },
    { ENTRY: '2' },
    { ENTRY: '-1,0' },
    { EXIT: '0,0' },
    { PERFECT: 'yes' },
    { SEED: 'abc' },
    { WIDTH: '2', HEIGHT: '2', EXIT: '1,1', PERFECT: 'False' },
    { OUTPUT_FILE: '' },
  ])
    it(`rejects ${JSON.stringify(change)}`, () =>
      expect(() => validate({ ...defaultDraft, ...change })).toThrow());
  it('does not support inline comments', () =>
    expect(() => validate({ ...defaultDraft, WIDTH: '16 # comment' })).toThrow());
});
