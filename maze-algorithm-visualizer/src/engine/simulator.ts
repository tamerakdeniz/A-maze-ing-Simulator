import { coordinates, type Config } from './config';
import {
  initialState,
  type State,
  type Event,
  type Stage,
  type Patch,
  type Timeline,
} from './history';
export const directions = [
  [0, -1, 1, 4, 'N'],
  [1, 0, 2, 8, 'E'],
  [0, 1, 4, 1, 'S'],
  [-1, 0, 8, 2, 'W'],
] as const;
export function random(seed: string) {
  let s = 2166136261;
  for (const ch of seed) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function neighbors(cell: number, c: Config, pattern: Set<number>): [number, number][] {
  const x = cell % c.width,
    y = Math.floor(cell / c.width);
  return directions.flatMap(([dx, dy], i) => {
    const nx = x + dx,
      ny = y + dy,
      n = ny * c.width + nx;
    return nx >= 0 && nx < c.width && ny >= 0 && ny < c.height && !pattern.has(n)
      ? [[n, i] as [number, number]]
      : [];
  });
}
export function patternCandidates(c: Config) {
  if (c.width < 9 || c.height < 7) return [];
  const p: [number, number][] = [];
  for (let y = 1; y < c.height - 5; y++) for (let x = 1; x < c.width - 7; x++) p.push([x, y]);
  const mx = Math.floor((c.width - 7) / 2),
    my = Math.floor((c.height - 5) / 2);
  return p
    .sort(
      (a, b) =>
        Math.abs(a[0] - mx) + Math.abs(a[1] - my) - (Math.abs(b[0] - mx) + Math.abs(b[1] - my)),
    )
    .map(([x, y]) =>
      ['#.#.###', '#.#...#', '###.###', '..#.#..', '..#.###'].flatMap((row, dy) =>
        [...row].flatMap((mark, dx) => (mark === '#' ? [(y + dy) * c.width + x + dx] : [])),
      ),
    );
}
export function openSquares(grid: number[], c: Config, cell?: number): number[][] {
  const found: number[][] = [];
  for (let y = 0; y < c.height - 2; y++)
    for (let x = 0; x < c.width - 2; x++) {
      if (
        cell !== undefined &&
        (x > cell % c.width ||
          x + 2 < cell % c.width ||
          y > Math.floor(cell / c.width) ||
          y + 2 < Math.floor(cell / c.width))
      )
        continue;
      let open = true;
      const cells: number[] = [];
      for (let dy = 0; dy < 3; dy++)
        for (let dx = 0; dx < 3; dx++) {
          const n = (y + dy) * c.width + x + dx;
          cells.push(n);
          if ((dx < 2 && grid[n] & 2) || (dy < 2 && grid[n] & 4)) open = false;
        }
      if (open) found.push(cells);
    }
  return found;
}
export const degree = (v: number) =>
  4 - ((v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1) + ((v >> 3) & 1));
export function serialize(s: State, c: Config) {
  const rows = Array.from({ length: c.height }, (_, y) =>
    s.grid
      .slice(y * c.width, (y + 1) * c.width)
      .map((v) => v.toString(16).toUpperCase())
      .join(''),
  );
  return [...rows, '', coordinates(c.entry, c), coordinates(c.exit, c), s.path].join('\n') + '\n';
}
export function simulate(c: Config): Timeline {
  const s = initialState(c.width * c.height),
    events: Event[] = [],
    rng = random(c.seed);
  let patches: Patch[] = [];
  let stage: Stage = 'Validation';
  const set = <K extends keyof State>(key: K, value: State[K]) => {
    patches.push({ key, before: structuredClone(s[key]), after: structuredClone(value) });
    s[key] = value;
  };
  const at = (key: keyof State, index: number, value: number | string) => {
    const a = s[key] as (number | string)[];
    patches.push({ key, index, before: a[index], after: value });
    a[index] = value;
  };
  const splice = (
    key: 'stack' | 'queue' | 'pathCells',
    index: number,
    count: number,
    ...added: number[]
  ) => {
    const removed = s[key].splice(index, count, ...added);
    patches.push({ key, at: index, removed, added });
  };
  const emit = (op: string, text: string, cells: number[] = []) => {
    events.push({ stage, op, text, patches, cells });
    patches = [];
  };
  const shuffle = <T>(list: T[]) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const fail = (message: string) => {
    set('error', message);
    emit('error', message);
    return { events, size: s.grid.length };
  };
  emit(
    'validate',
    `Dimensions, distinct endpoints, mode and integer seed ${c.seed} are valid. Coordinates begin at the upper-left.`,
  );
  stage = '42 pattern';
  const candidates = patternCandidates(c);
  const reserved = new Set([
    c.entry,
    c.exit,
    ...(c.perfect ? [] : [Math.floor(c.height / 2) * c.width + Math.floor(c.width / 2)]),
  ]);
  if (!candidates.length) emit('omit', 'Warning: below 9 × 7, the 42 pattern is omitted.');
  else {
    let found = false;
    for (const candidate of candidates) {
      set('pattern', candidate);
      const conflicts = candidate.filter((n) => reserved.has(n));
      emit(
        'place',
        conflicts.length
          ? 'Candidate overlaps an endpoint or the reserved non-perfect centre; try the next nearest position.'
          : 'Place the blocked 42 cells. The corridor around its 7 × 5 box remains traversable.',
        conflicts,
      );
      if (!conflicts.length) {
        found = true;
        break;
      }
    }
    if (!found) return fail('entry or exit conflicts with the 42 pattern');
  }
  const pattern = new Set(s.pattern),
    cells = Array.from({ length: s.grid.length }, (_, i) => i).filter((i) => !pattern.has(i));
  const ns = (n: number) => neighbors(n, c, pattern);
  const open = (a: number, b: number, d: number) => {
    at('grid', a, s.grid[a] & ~directions[d][2]);
    at('grid', b, s.grid[b] & ~directions[d][3]);
  };
  const tryOpen = (a: number, b: number, d: number) => {
    open(a, b, d);
    emit(
      'open',
      `Open both sides: (${coordinates(a, c)}) &= ~${directions[d][2]}; (${coordinates(b, c)}) &= ~${directions[d][3]}.`,
      [a, b],
    );
    const squares = openSquares(s.grid, c, a);
    const checked: number[] = [];
    for (
      let y = Math.max(0, Math.floor(a / c.width) - 2);
      y < Math.min(Math.floor(a / c.width) + 1, c.height - 2);
      y++
    )
      for (
        let x = Math.max(0, (a % c.width) - 2);
        x < Math.min((a % c.width) + 1, c.width - 2);
        x++
      )
        for (let dy = 0; dy < 3; dy++)
          for (let dx = 0; dx < 3; dx++) checked.push((y + dy) * c.width + x + dx);
    set('squares', [...new Set(checked)]);
    emit(
      'check',
      `${squares.length ? 'Reject: a fully open 3 × 3 area exists.' : 'Accept: no fully open 3 × 3 area touches this cell.'} Outlined cells belong to the tested windows.`,
      [a, b],
    );
    if (squares.length) {
      at('grid', a, s.grid[a] | directions[d][2]);
      at('grid', b, s.grid[b] | directions[d][3]);
      emit(
        'rollback',
        'Restore both wall bits with |= wall. This opening would make the corridor too wide.',
        [a, b],
      );
    }
    set('squares', []);
    return !squares.length;
  };
  let success = false;
  for (let attempt = 1; attempt <= 100; attempt++) {
    stage = 'Initialize';
    set('attempt', attempt);
    set('grid', Array(s.grid.length).fill(15));
    set('visited', Array(s.grid.length).fill(0));
    set('stack', []);
    set('loops', 0);
    set('current', -1);
    set('neighbor', -1);
    set('eligible', []);
    set('order', []);
    emit(
      'initialize',
      `Attempt ${attempt} of 100: initialize every cell to 15 (1111). All four walls are closed.`,
    );
    stage = 'DFS generation';
    at('visited', c.entry, 1);
    splice('stack', 0, 0, c.entry);
    emit('push', 'Visit the entry and push it onto the DFS stack.', [c.entry]);
    while (s.stack.length) {
      const a = s.stack.at(-1)!;
      set('current', a);
      set('neighbor', -1);
      const options = ns(a).filter(([n]) => !s.visited[n]);
      set(
        'eligible',
        options.map(([n]) => n),
      );
      emit(
        'neighbors',
        `Inspect the stack top (${coordinates(a, c)}): ${options.length} unvisited, non-pattern neighbors.`,
        [a],
      );
      if (!options.length) {
        splice('stack', s.stack.length - 1, 1);
        emit('pop', 'No eligible neighbor: pop the stack and backtrack. The cell stays visited.', [
          a,
        ]);
        continue;
      }
      const [b, d] = options[Math.floor(rng() * options.length)];
      set('neighbor', b);
      emit('choose', `Randomly choose (${coordinates(b, c)}) from the eligible neighbors.`, [b]);
      open(a, b, d);
      emit(
        'open',
        `Remove the shared wall on both cells: &= ~${directions[d][2]} and &= ~${directions[d][3]}.`,
        [a, b],
      );
      at('visited', b, 1);
      splice('stack', s.stack.length, 0, b);
      emit('push', 'Mark the selected cell visited and push it onto the stack.', [b]);
    }
    if (s.visited.reduce((a, b) => a + b, 0) !== cells.length)
      return fail('42 pattern disconnects the available corridors');
    if (c.perfect) {
      success = true;
      break;
    }
    stage = 'Extra passages';
    const order = shuffle([...cells]);
    set('order', order);
    set('eligible', []);
    set('neighbor', -1);
    emit(
      'shuffle',
      'Shuffle all traversable cells. Visit dead ends in this order to add cycles and reduce avoidable dead ends.',
    );
    const dead = new Set(order.filter((n) => degree(s.grid[n]) === 1 && ns(n).length > 1));
    for (const a of order) {
      if (s.loops >= 2 && dead.size <= 2) break;
      set('current', a);
      emit(
        'select',
        degree(s.grid[a]) === 1
          ? `Select dead end (${coordinates(a, c)}); ${dead.size} avoidable dead ends remain.`
          : 'Skip this cell: its degree is not one.',
        [a],
      );
      if (degree(s.grid[a]) !== 1) continue;
      const options = shuffle(ns(a));
      set(
        'eligible',
        options.map(([n]) => n),
      );
      emit(
        'shuffle',
        'Shuffle this dead end’s neighbors. Try closed-wall candidates in this order.',
        options.map(([n]) => n),
      );
      for (const [b, d] of options) {
        set('neighbor', b);
        emit(
          'candidate',
          s.grid[a] & directions[d][2]
            ? 'This shared wall is closed; try opening it.'
            : 'The passage is already open; skip it.',
          [a, b],
        );
        if (!(s.grid[a] & directions[d][2])) continue;
        if (tryOpen(a, b, d)) {
          set('loops', s.loops + 1);
          dead.delete(a);
          dead.delete(b);
          emit(
            'accept',
            `Keep this passage. Added cycles: ${s.loops}; avoidable dead ends: ${dead.size}.`,
            [a, b],
          );
          break;
        }
      }
    }
    emit(
      'fallback',
      s.loops >= 2
        ? 'Fallback pass is unnecessary: at least two cycles already exist.'
        : 'Fallback pass: use the same shuffled cell order, with NESW neighbor order, until two cycles exist.',
    );
    for (const a of order) {
      if (s.loops >= 2) break;
      set('current', a);
      set(
        'eligible',
        ns(a).map(([n]) => n),
      );
      for (const [b, d] of ns(a)) {
        set('neighbor', b);
        emit('candidate', 'Fallback examines this shared wall in NESW order.', [a, b]);
        if (s.grid[a] & directions[d][2])
          if (tryOpen(a, b, d)) {
            set('loops', s.loops + 1);
            dead.delete(a);
            dead.delete(b);
            emit('accept', `Fallback accepted passage; ${s.loops} cycles.`, [a, b]);
            break;
          }
      }
    }
    if (s.loops >= 2 && dead.size <= 2) {
      emit(
        'constraints',
        `Generation accepted: ${s.loops} cycles and ${dead.size} avoidable dead ends.`,
      );
      success = true;
      break;
    }
    emit(
      'retry',
      `Constraints failed: ${s.loops} cycles and ${dead.size} avoidable dead ends. ${attempt < 100 ? 'Retry from a closed grid, continuing the random stream.' : 'The 100-attempt limit is exhausted.'}`,
    );
  }
  if (!success) return fail('cannot build a playable board with these parameters');
  stage = 'BFS search';
  set('eligible', []);
  set('order', []);
  set('neighbor', -1);
  at('discovered', c.entry, 1);
  at('distances', c.entry, 0);
  splice('queue', 0, 0, c.entry);
  emit(
    'enqueue',
    'Discover the entry at distance 0. BFS uses a FIFO queue; equal-cost moves make its first discovery shortest.',
    [c.entry],
  );
  while (s.queue.length) {
    const a = s.queue[0];
    splice('queue', 0, 1);
    set('current', a);
    set('neighbor', -1);
    emit('dequeue', `Dequeue the front: (${coordinates(a, c)}), distance ${s.distances[a]}.`, [a]);
    if (a === c.exit) {
      emit(
        'stop',
        'The exit was dequeued. Stop searching; the remaining queue need not be explored.',
        [a],
      );
      break;
    }
    for (const [b, d] of ns(a)) {
      set('neighbor', b);
      emit('examine', `Examine ${directions[d][4]} neighbor (${coordinates(b, c)}).`, [a, b]);
      if (s.grid[a] & directions[d][2]) {
        emit('blocked', 'The wall bit is 1: movement is blocked. BFS never changes the walls.', [
          a,
          b,
        ]);
        continue;
      }
      if (s.discovered[b]) {
        emit('seen', 'Already discovered; preserve its first predecessor and shortest distance.', [
          b,
        ]);
        continue;
      }
      at('discovered', b, 1);
      at('distances', b, s.distances[a] + 1);
      at('predecessors', b, a);
      at('directions', b, directions[d][4]);
      splice('queue', s.queue.length, 0, b);
      emit(
        'enqueue',
        `Discover and enqueue (${coordinates(b, c)}), distance ${s.distances[b]}. Record predecessor (${coordinates(a, c)}) and direction ${directions[d][4]}.`,
        [b],
      );
    }
  }
  if (!s.discovered[c.exit]) return fail('exit cannot be reached');
  stage = 'Reconstruct';
  let cell = c.exit;
  splice('pathCells', 0, 0, cell);
  emit('trace', 'Start at the exit and follow predecessor records backward.', [cell]);
  while (cell !== c.entry) {
    set('current', cell);
    set('reversePath', s.reversePath + s.directions[cell]);
    cell = s.predecessors[cell];
    splice('pathCells', s.pathCells.length, 0, cell);
    emit(
      'trace',
      `Append the stored direction, then follow the predecessor to (${coordinates(cell, c)}).`,
      [cell],
    );
  }
  set('path', [...s.reversePath].reverse().join(''));
  emit('reverse', 'Reverse the collected directions into the final entry-to-exit NESW path.');
  stage = 'Serialize';
  set('output', serialize(s, c));
  set('complete', true);
  set('neighbor', -1);
  emit(
    'serialize',
    `Serialize ${c.height} uppercase hex rows, a blank line, entry, exit and the ${s.path.length}-move shortest path. Include a final newline.`,
  );
  return { events, size: s.grid.length };
}
export function metrics(s: State, c: Config) {
  const p = new Set(s.pattern),
    cells = s.grid.map((_, i) => i).filter((n) => !p.has(n));
  let edges = 0,
    deadEnds = 0,
    avoidable = 0,
    components = 0;
  const seen = new Set<number>();
  for (const a of cells) {
    const degreeA = degree(s.grid[a]);
    edges += degreeA;
    if (degreeA === 1) {
      deadEnds++;
      if (neighbors(a, c, p).length > 1) avoidable++;
    }
    if (!seen.has(a)) {
      components++;
      const stack = [a];
      seen.add(a);
      while (stack.length) {
        const n = stack.pop()!;
        for (const [b, d] of neighbors(n, c, p))
          if (!(s.grid[n] & directions[d][2]) && !seen.has(b)) {
            seen.add(b);
            stack.push(b);
          }
      }
    }
  }
  edges /= 2;
  return {
    traversable: cells.length,
    visited: s.visited.reduce((a, b) => a + b, 0),
    edges,
    components,
    cycles: edges - cells.length + components,
    deadEnds,
    avoidable,
    solution: s.path.length,
  };
}
