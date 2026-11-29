import type { Config } from '../engine/config';
import type { State, Event } from '../engine/history';
interface Props {
  state: State;
  config: Config;
  event?: Event;
  selected: number;
  onSelect: (n: number) => void;
  compact?: boolean;
}
export function Maze({ state: s, config: c, event, selected, onSelect, compact = false }: Props) {
  const pattern = new Set(s.pattern),
    stack = new Set(s.stack),
    queue = new Set(s.queue),
    eligible = new Set(s.eligible),
    squares = new Set(s.squares),
    path = new Set(s.pathCells),
    changed = new Set(event?.cells ?? []);
  const bfs =
    event?.stage === 'BFS search' || event?.stage === 'Reconstruct' || event?.stage === 'Serialize';
  return (
    <svg
      className="maze"
      viewBox={`-1 -1 ${c.width * 32 + 2} ${c.height * 32 + 2}`}
      role="grid"
      aria-label={compact ? 'Comparison maze' : 'Interactive maze; use arrow keys to select a cell'}
      tabIndex={0}
      onKeyDown={(e) => {
        let n = selected;
        if (e.key === 'ArrowRight') n = Math.min(c.width * c.height - 1, n + 1);
        else if (e.key === 'ArrowLeft') n = Math.max(0, n - 1);
        else if (e.key === 'ArrowDown') n = Math.min(c.width * c.height - 1, n + c.width);
        else if (e.key === 'ArrowUp') n = Math.max(0, n - c.width);
        else return;
        e.preventDefault();
        onSelect(n);
      }}
    >
      {s.grid.map((wall, n) => {
        const x = (n % c.width) * 32,
          y = Math.floor(n / c.width) * 32;
        const blocked = pattern.has(n),
          current = s.current === n;
        let fill = 'var(--maze-empty, #fff)';
        if (s.visited[n]) fill = 'var(--maze-visited, #edf3ff)';
        if (stack.has(n)) fill = 'var(--maze-stack, #cfddff)';
        if (bfs && s.discovered[n]) fill = 'var(--maze-discovered, #e0f2ed)';
        if (queue.has(n)) fill = 'var(--maze-queue, #c8e8e0)';
        if (path.has(n)) fill = 'var(--maze-path, #bbe4d7)';
        if (eligible.has(n) && !bfs) fill = 'var(--maze-eligible, #e6dcff)';
        if (current) fill = 'var(--maze-current, #8eafff)';
        if (blocked) fill = 'var(--maze-blocked, #273c59)';
        return (
          <g
            key={n}
            role="gridcell"
            aria-label={`Cell ${n % c.width},${Math.floor(n / c.width)}, walls ${wall}${blocked ? ', blocked 42 pattern' : ''}`}
            onClick={() => onSelect(n)}
            className="cell"
          >
            <rect x={x} y={y} width="32" height="32" fill={fill} />
            {blocked && (
              <text x={x + 16} y={y + 21} fill="var(--maze-blocked-text, #7690b1)">
                #
              </text>
            )}
            {!blocked && (
              <>
                <text
                  x={x + 16}
                  y={y + 21}
                  fill={current ? 'var(--maze-current-text, #183c85)' : 'var(--maze-text, #327c6a)'}
                >
                  {n === c.entry
                    ? 'E'
                    : n === c.exit
                      ? 'X'
                      : path.has(n)
                        ? '•'
                        : current
                          ? '●'
                          : queue.has(n)
                            ? '○'
                            : stack.has(n)
                              ? '·'
                              : bfs && s.distances[n] >= 0
                                ? s.distances[n]
                                : eligible.has(n)
                                  ? '◇'
                                  : s.visited[n]
                                    ? '✓'
                                    : ''}
                </text>
              </>
            )}
            {(wall & 1) !== 0 && <path d={`M${x},${y}h32`} />}{' '}
            {(wall & 8) !== 0 && <path d={`M${x},${y}v32`} />}{' '}
            {(wall & 2) !== 0 && <path d={`M${x + 32},${y}v32`} />}{' '}
            {(wall & 4) !== 0 && <path d={`M${x},${y + 32}h32`} />}
            {squares.has(n) && (
              <rect className="square-check" x={x + 3} y={y + 3} width="26" height="26" />
            )}
            {changed.has(n) && (
              <rect className="changed" x={x + 4} y={y + 4} width="24" height="24" />
            )}
            {n === selected && !compact && (
              <rect className="selected-cell" x={x + 2} y={y + 2} width="28" height="28" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
