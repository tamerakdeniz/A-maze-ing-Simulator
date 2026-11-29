export const stages = [
  'Validation',
  '42 pattern',
  'Initialize',
  'DFS generation',
  'Extra passages',
  'BFS search',
  'Reconstruct',
  'Serialize',
] as const;
export type Stage = (typeof stages)[number];
export interface State {
  grid: number[];
  pattern: number[];
  visited: number[];
  discovered: number[];
  distances: number[];
  predecessors: number[];
  directions: string[];
  stack: number[];
  queue: number[];
  eligible: number[];
  order: number[];
  squares: number[];
  pathCells: number[];
  current: number;
  neighbor: number;
  attempt: number;
  loops: number;
  reversePath: string;
  path: string;
  output: string;
  complete: boolean;
  error: string;
}
export function initialState(n: number): State {
  return {
    grid: Array(n).fill(15),
    pattern: [],
    visited: Array(n).fill(0),
    discovered: Array(n).fill(0),
    distances: Array(n).fill(-1),
    predecessors: Array(n).fill(-1),
    directions: Array(n).fill(''),
    stack: [],
    queue: [],
    eligible: [],
    order: [],
    squares: [],
    pathCells: [],
    current: -1,
    neighbor: -1,
    attempt: 0,
    loops: 0,
    reversePath: '',
    path: '',
    output: '',
    complete: false,
    error: '',
  };
}
export type Patch =
  | { key: keyof State; index?: number; before: unknown; after: unknown }
  | { key: 'stack' | 'queue' | 'pathCells'; at: number; removed: number[]; added: number[] };
export interface Event {
  stage: Stage;
  op: string;
  text: string;
  patches: Patch[];
  cells: number[];
}
export interface Timeline {
  events: Event[];
  size: number;
}
export function apply(state: State, event: Event, forward = true) {
  for (const p of forward ? event.patches : [...event.patches].reverse()) {
    if ('at' in p) {
      state[p.key].splice(
        p.at,
        (forward ? p.removed : p.added).length,
        ...(forward ? p.added : p.removed),
      );
    } else {
      const v = structuredClone(forward ? p.after : p.before);
      if (p.index !== undefined) (state[p.key] as unknown[])[p.index] = v;
      else Object.assign(state, { [p.key]: v });
    }
  }
}
/** Checkpoints are a bounded cache, not one full grid per event. */
export class History {
  state: State;
  position = -1;
  private cache = new Map<number, State>();
  constructor(public timeline: Timeline) {
    this.state = initialState(timeline.size);
  }
  seek(target: number): State {
    target = Math.max(-1, Math.min(target, this.timeline.events.length - 1));
    if (Math.abs(target - this.position) > 256) {
      let best = -1;
      for (const k of this.cache.keys()) if (k <= target && k > best) best = k;
      if (best >= 0 && Math.abs(target - best) < Math.abs(target - this.position)) {
        this.state = structuredClone(this.cache.get(best)!);
        this.position = best;
      } else if (target < this.position) {
        this.state = initialState(this.timeline.size);
        this.position = -1;
      }
    }
    while (this.position < target) {
      apply(this.state, this.timeline.events[++this.position]);
      if (this.position % 256 === 0) {
        this.cache.set(this.position, structuredClone(this.state));
        if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value!);
      }
    }
    while (this.position > target) apply(this.state, this.timeline.events[this.position--], false);
    return this.state;
  }
}
