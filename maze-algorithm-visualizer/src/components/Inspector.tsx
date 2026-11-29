import { coordinates, type Config } from '../engine/config';
import type { Event, State, Stage } from '../engine/history';
const code: Record<Stage, [string, string][]> = {
  Validation: [['validate', 'validate dimensions, endpoints, mode, seed']],
  '42 pattern': [
    ['place', 'for origin in nearest_valid_origins:'],
    ['place', '  reject reserved-cell intersections'],
    ['omit', 'if too small: omit pattern with warning'],
  ],
  Initialize: [['initialize', 'grid = [[15] * width for each row]']],
  'DFS generation': [
    ['push', 'visited.add(entry); stack.push(entry)'],
    ['neighbors', 'current = stack[-1]; find unvisited neighbors'],
    ['pop', 'if no neighbors: stack.pop()'],
    ['choose', 'next = random.choice(neighbors)'],
    ['open', 'open both sides of shared wall'],
    ['push', 'visited.add(next); stack.push(next)'],
  ],
  'Extra passages': [
    ['shuffle', 'shuffle(cells); track avoidable dead ends'],
    ['select', 'for cell in cells: select degree == 1'],
    ['shuffle', '  shuffle(neighbors)'],
    ['candidate', '  for neighbor: if shared wall closed'],
    ['open', '    open both sides'],
    ['check', '    check touching 3×3 areas'],
    ['rollback', '    if fully open: restore both bits'],
    ['accept', '    else: loops += 1; update dead ends'],
    ['fallback', 'if loops < 2: fallback in NESW order'],
    ['constraints', 'accept if loops >= 2 and dead ends <= 2'],
    ['retry', 'otherwise retry; maximum 100 attempts'],
  ],
  'BFS search': [
    ['enqueue', 'discover entry; queue.append(entry)'],
    ['dequeue', 'current = queue.popleft()'],
    ['stop', 'if current == exit: break'],
    ['examine', 'for neighbor in NESW order:'],
    ['blocked', '  if wall closed: continue'],
    ['seen', '  if already discovered: continue'],
    ['enqueue', '  record distance, predecessor, direction'],
    ['enqueue', '  discover neighbor; queue.append(neighbor)'],
  ],
  Reconstruct: [
    ['trace', 'while cell != entry:'],
    ['trace', '  append direction; cell = predecessor'],
    ['reverse', 'path = reverse(collected directions)'],
  ],
  Serialize: [
    ['serialize', 'write hex rows + blank line'],
    ['serialize', 'write entry + exit + NESW path'],
    ['serialize', 'terminate every line with newline'],
  ],
};
export function Explanation({
  state: s,
  event,
  config: c,
}: {
  state: State;
  event?: Event;
  config: Config;
}) {
  const bfs =
    event?.stage === 'BFS search' || event?.stage === 'Reconstruct' || event?.stage === 'Serialize';
  const list = bfs ? s.queue : s.stack;
  return (
    <>
      <section className="panel explanation">
        <div className="eyebrow">UNDER THE HOOD</div>
        <h2>{event?.stage ?? 'Ready when you are'}</h2>
        <p className="step-explanation" aria-live="polite">
          {event?.text ??
            'Start playback or step forward to follow the complete pipeline, one operation at a time.'}
        </p>
        <div className="code-title">
          PSEUDOCODE <span>{event?.op ?? 'ready'}</span>
        </div>
        <div className="pseudocode">
          {code[event?.stage ?? 'Validation'].map(([op, line], i) => (
            <div key={i} className={op === event?.op ? 'active' : ''}>
              <span>{i + 1}</span>
              <code>{line}</code>
            </div>
          ))}
        </div>
      </section>
      <section className="panel structure">
        <div className="section-title">
          <h3>{bfs ? 'BFS queue' : 'DFS stack'}</h3>
          <span className="badge">{list.length} cells</span>
        </div>
        <p className="muted">{bfs ? 'FIFO · front leaves first' : 'LIFO · last in, first out'}</p>
        <div className="structure-list">
          {list.length ? (
            list.map((n, i) => (
              <span
                key={`${i}-${n}`}
                className={bfs ? (i === 0 ? 'head' : '') : i === list.length - 1 ? 'head' : ''}
              >
                {coordinates(n, c)}
                {(bfs ? i === 0 : i === list.length - 1) && (
                  <small>{bfs ? ' FRONT' : ' TOP'}</small>
                )}
              </span>
            ))
          ) : (
            <span className="empty">The {bfs ? 'queue' : 'stack'} is empty.</span>
          )}
        </div>
        {s.eligible.length > 0 && (
          <p className="muted">
            Neighbor order: {s.eligible.map((n) => `(${coordinates(n, c)})`).join(' · ')}
          </p>
        )}
        {s.order.length > 0 && (
          <details>
            <summary>Shuffled cell order ({s.order.length})</summary>
            <div className="order">{s.order.map((n) => `(${coordinates(n, c)})`).join(' ')}</div>
          </details>
        )}
      </section>
    </>
  );
}
export function Bitmask({
  state: s,
  config: c,
  selected,
  event,
}: {
  state: State;
  config: Config;
  selected: number;
  event?: Event;
}) {
  const value = s.grid[selected];
  const edits = event?.patches.filter((p) => 'index' in p && p.key === 'grid') ?? [];
  return (
    <section className="panel bitmask">
      <div className="section-title">
        <h3>Cell inspector</h3>
        <span className="badge">{coordinates(selected, c)}</span>
      </div>
      <p className="muted">Click a cell or use the maze’s arrow keys.</p>
      <div className="encodings">
        <div>
          <small>DECIMAL</small>
          <strong>{value}</strong>
        </div>
        <div>
          <small>HEX</small>
          <strong>{value.toString(16).toUpperCase()}</strong>
        </div>
        <div>
          <small>BINARY · W S E N</small>
          <strong>{value.toString(2).padStart(4, '0')}</strong>
        </div>
      </div>
      <div className="bits">
        {[
          ['N', 1],
          ['E', 2],
          ['S', 4],
          ['W', 8],
        ].map(([label, bit]) => (
          <div key={label}>
            <span>
              {label} = {bit}
            </span>
            <b>{value & Number(bit) ? '1 · closed' : '0 · open'}</b>
          </div>
        ))}
      </div>
      {s.distances[selected] >= 0 && (
        <p className="muted">
          BFS distance: {s.distances[selected]} · predecessor:{' '}
          {s.predecessors[selected] < 0 ? 'entry' : coordinates(s.predecessors[selected], c)}{' '}
          {s.directions[selected]}
        </p>
      )}
      {edits.map(
        (p, i) =>
          'index' in p && (
            <p className="wall-change" key={i}>
              ({coordinates(p.index!, c)}) {String(p.before)} → {String(p.after)}{' '}
              <code>{event?.op === 'rollback' ? '|= wall' : '&= ~wall'}</code>
            </p>
          ),
      )}
    </section>
  );
}
