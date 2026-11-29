import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Download,
  Upload,
  Layers,
  GitBranch,
  Settings2,
  Check,
  Command,
  RotateCcw,
  Sun,
  Moon,
} from 'lucide-react';
import {
  defaultDraft,
  validate,
  parseConfig,
  exportConfig,
  freshSeed,
  type Config,
  type Draft,
} from './engine/config';
import { History, initialState, stages, type Timeline } from './engine/history';
import { metrics, serialize } from './engine/simulator';
import { usePlayback } from './usePlayback';
import { Maze } from './components/Maze';
import { Explanation, Bitmask } from './components/Inspector';
function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name.split(/[\\/]/).pop() || 'maze.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const initialConfig = validate(defaultDraft);
export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#080f20' : '#f5f7fb');
    try {
      localStorage.setItem('maze-theme', theme);
    } catch {
      /* Private browsing may disable storage. */
    }
  }, [theme]);
  const [draft, setDraft] = useState<Draft>(defaultDraft),
    [config, setConfig] = useState<Config>(initialConfig),
    [timeline, setTimeline] = useState<Timeline | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [selected, setSelected] = useState(0),
    [tab, setTab] = useState<'inspect' | 'output' | 'events'>('inspect'),
    [compare, setCompare] = useState(false),
    [other, setOther] = useState<Timeline | null>(null),
    [otherError, setOtherError] = useState('');
  const playback = usePlayback(timeline);
  const { history, position, playing, setPlaying, seek } = playback;
  const input = useRef<HTMLInputElement>(null);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    setLoading(true);
    setTimeline(null);
    const worker = new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      if (e.data.error) setError(e.data.error);
      else setTimeline(e.data.timeline);
      setLoading(false);
    };
    worker.onerror = () => {
      setError('Simulation worker failed. Reload and try again.');
      setLoading(false);
    };
    worker.postMessage(config);
    return () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    };
  }, [config, generation]);
  useEffect(() => {
    setOther(null);
    setOtherError('');
    if (!compare) return;
    const worker = new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      if (e.data.error) setOtherError(e.data.error);
      else setOther(e.data.timeline);
    };
    worker.onerror = () => setOtherError('Comparison simulation failed.');
    try {
      const c = validate({
        ...defaultDraft,
        WIDTH: String(config.width),
        HEIGHT: String(config.height),
        ENTRY: `${config.entry % config.width},${Math.floor(config.entry / config.width)}`,
        EXIT: `${config.exit % config.width},${Math.floor(config.exit / config.width)}`,
        SEED: config.seed,
        PERFECT: config.perfect ? 'False' : 'True',
        OUTPUT_FILE: config.outputFile,
      });
      worker.postMessage(c);
    } catch (e) {
      setOtherError((e as Error).message);
    }
    return () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    };
    // Comparison uses the applied configuration, never partially edited fields.
  }, [compare, config, generation]);
  const state = history?.state ?? initialState(config.width * config.height),
    event = timeline?.events[position];
  const m = metrics(state, config);
  const stageStarts = useMemo(
    () =>
      timeline
        ? timeline.events.flatMap((e, i) =>
            i === 0 || e.stage !== timeline.events[i - 1].stage
              ? [{ stage: e.stage, index: i }]
              : [],
          )
        : [],
    [timeline],
  );
  const comparisonHistory = useMemo(() => (other ? new History(other) : null), [other]);
  const otherView = useMemo(() => {
    if (!other || !comparisonHistory) return null;
    const h = comparisonHistory;
    const target = event ? other.events.findIndex((e) => e.stage === event.stage) : -1;
    let index = target;
    if (state.complete) index = other.events.length - 1;
    else if (target >= 0 && timeline) {
      const start = stageStarts.filter((x) => x.index <= position).at(-1)?.index ?? 0;
      const offset = position - start;
      const end = other.events.findIndex((e, i) => i > target && e.stage !== event?.stage);
      index = Math.min(target + offset, end < 0 ? other.events.length - 1 : end - 1);
    }
    return { state: h.seek(index), event: other.events[index] };
  }, [other, comparisonHistory, event, position, state.complete, timeline, stageStarts]);
  const apply = (next = draft) => {
    try {
      const c = validate(next);
      setPlaying(false);
      setTimeline(null);
      setConfig(c);
      setGeneration((n) => n + 1);
      setDraft({ ...next, SEED: c.seed });
      setSelected(0);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const finalIndex = (timeline?.events.length ?? 1) - 1;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,button,[role="grid"]')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (timeline) setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') seek(position + 1);
      else if (e.key === 'ArrowLeft') seek(position - 1);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [timeline, setPlaying, seek, position]);
  return (
    <>
      <header className="app-header">
        <a href="#" className="brand">
          <span className="brand-icon">
            <GitBranch size={22} />
          </span>
          <strong>
            A-Maze-ing<span> / Algorithm Lab</span>
          </strong>
        </a>
        <div className="header-meta">
          <span>DFS generates. BFS solves.</span>
          <span className="local-badge">LOCAL SIMULATION</span>
          <button
            className="theme-toggle"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
          </button>
        </div>
      </header>
      <main>
        <div className="page-heading">
          <div>
            <div className="eyebrow">THE ALGORITHM, UNPACKED</div>
            <h1>Find your way through the logic.</h1>
            <p>Explore maze generation and shortest paths, one reversible step at a time.</p>
          </div>
          <label className={`compare-toggle ${compare ? 'checked' : ''}`}>
            <input
              type="checkbox"
              checked={compare}
              onChange={(e) => setCompare(e.target.checked)}
            />
            <Layers size={17} />
            Compare modes
          </label>
        </div>
        <div className="workspace">
          <aside className="configuration panel">
            <div className="section-title">
              <h2>
                <Settings2 size={18} />
                Configuration
              </h2>
              <span className="badge">INPUT</span>
            </div>
            <p className="muted">Set the rules. Follow every decision.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                apply();
              }}
            >
              <div className="field-pair">
                {(['WIDTH', 'HEIGHT'] as const).map((k) => (
                  <label key={k}>
                    {k === 'WIDTH' ? 'Width' : 'Height'}
                    <input
                      type="number"
                      min="1"
                      value={draft[k]}
                      onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <div className="field-pair">
                {(['ENTRY', 'EXIT'] as const).map((k) => (
                  <label key={k}>
                    {k === 'ENTRY' ? 'Entry (x,y)' : 'Exit (x,y)'}
                    <input
                      value={draft[k]}
                      onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <div className="field-label">Generation mode</div>
              <div className="mode-choice">
                {['True', 'False'].map((v) => (
                  <button
                    type="button"
                    key={v}
                    className={draft.PERFECT === v ? 'selected' : ''}
                    onClick={() => setDraft({ ...draft, PERFECT: v })}
                  >
                    {v === 'True' ? 'Perfect' : 'Non-perfect'}
                    {draft.PERFECT === v && <Check size={14} />}
                  </button>
                ))}
              </div>
              <p className="field-help">
                {draft.PERFECT === 'True'
                  ? 'A connected tree. One simple path between any two cells.'
                  : 'Add cycles and reduce avoidable dead ends, with 3 × 3 checks.'}
              </p>
              <label>
                Seed <span className="optional">optional integer</span>
                <input
                  value={draft.SEED}
                  placeholder="Random if empty"
                  onChange={(e) => setDraft({ ...draft, SEED: e.target.value })}
                />
              </label>
              <label>
                Output filename
                <input
                  value={draft.OUTPUT_FILE}
                  onChange={(e) => setDraft({ ...draft, OUTPUT_FILE: e.target.value })}
                />
              </label>
              <button className="primary apply" type="submit" disabled={loading}>
                <Play size={15} />
                {loading ? 'Building history…' : 'Apply / Generate'}
              </button>
              <button
                className="secondary regenerate"
                type="button"
                disabled={loading}
                onClick={() => apply({ ...draft, SEED: freshSeed() })}
              >
                <Shuffle size={15} />
                Regenerate with new seed
              </button>
            </form>
            <div className="config-actions">
              <button onClick={() => input.current?.click()}>
                <Upload size={14} />
                Import
              </button>
              <button onClick={() => download(exportConfig(draft), 'config.txt')}>
                <Download size={14} />
                Export
              </button>
              <input
                type="file"
                accept=".txt,.conf,.cfg,text/plain"
                ref={input}
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    try {
                      const d = parseConfig(await file.text());
                      if (d.OUTPUT_FILE.split(/[\\/]/).pop() === file.name)
                        throw new Error('OUTPUT_FILE must not overwrite the configuration');
                      validate(d);
                      setDraft(d);
                      setError('');
                    } catch (error) {
                      setError((error as Error).message);
                    }
                    e.target.value = '';
                  }
                }}
              />
            </div>
            <div className="config-note">
              <strong>A note on the grid</strong>
              <p>
                Seeded JavaScript randomness follows the same algorithms, but does not match
                Python’s random sequence.
              </p>
              <p>
                (0,0) is the upper-left corner. The dark “42” cells are blocked; the surrounding
                corridor is traversable.
              </p>
              <p>
                Browser limit: 625 cells.
                <br />
                Python limit: 1,000,000 cells.
              </p>
            </div>
          </aside>
          <section className="main-column">
            {error && (
              <div role="alert" className="error">
                {error}
              </div>
            )}
            {state.error && (
              <div role="alert" className="error">
                {state.error}
              </div>
            )}
            {config.width < 9 || config.height < 7 ? (
              <div className="warning">Small grid: the 42 pattern is omitted below 9 × 7.</div>
            ) : null}
            <section className="panel canvas-panel">
              <div className="canvas-header">
                <div>
                  <span className="status-tag">
                    {loading
                      ? 'PREPARING'
                      : state.complete
                        ? 'COMPLETE'
                        : playing
                          ? 'PLAYING'
                          : 'PAUSED'}
                  </span>
                  <h2>{event?.stage ?? 'Maze playground'}</h2>
                </div>
                <div className="canvas-meta">
                  {config.width} × {config.height}
                  <span>Seed {config.seed}</span>
                  <span>Attempt {state.attempt || 1} / 100</span>
                </div>
              </div>
              <div className={`maze-area ${compare ? 'comparison' : ''}`}>
                <div>
                  <div className="maze-label">
                    {config.perfect ? 'PERFECT · DFS TREE' : 'NON-PERFECT · EXTRA PASSAGES'}
                  </div>
                  <Maze
                    state={state}
                    config={config}
                    event={event}
                    selected={selected}
                    onSelect={setSelected}
                  />
                </div>
                {compare && (
                  <div>
                    <div className="maze-label">
                      {config.perfect ? 'NON-PERFECT · EXTRA PASSAGES' : 'PERFECT · DFS TREE'}
                    </div>
                    {otherView ? (
                      <>
                        <Maze
                          state={otherView.state}
                          config={{ ...config, perfect: !config.perfect }}
                          event={otherView.event}
                          selected={-1}
                          onSelect={() => {}}
                          compact
                        />
                        <p className="comparison-metrics">
                          {Object.entries(metrics(otherView.state, config))
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(' · ')}
                        </p>
                        {other?.events.at(-1)?.op === 'error' && (
                          <div className="error">{other.events.at(-1)?.text}</div>
                        )}
                      </>
                    ) : (
                      <p>{otherError || 'Building comparison…'}</p>
                    )}
                  </div>
                )}
              </div>
              {compare && (
                <p className="comparison-note">
                  Same applied seed and endpoints; stages align by event offset. Non-perfect mode
                  reserves the centre during pattern placement, so the starting grids can differ. An
                  unavailable stage remains at its initial state.
                </p>
              )}
              <div className="legend">
                <span>
                  <i className="visited" />✓ Visited
                </span>
                <span>
                  <i className="stack" />· Stack
                </span>
                <span>
                  <i className="current" />● Current
                </span>
                <span>
                  <i className="eligible" />◇ Eligible
                </span>
                <span>
                  <i className="queue" />○ Queue
                </span>
                <span>
                  <i className="path" />• Path
                </span>
                <span>
                  <i className="blocked" /># Blocked
                </span>
                <span>E Entry / X Exit</span>
              </div>
              <div className="playback">
                <div className="transport">
                  <button aria-label="Jump to start" disabled={!timeline} onClick={() => seek(-1)}>
                    <SkipBack size={18} />
                  </button>
                  <button
                    aria-label="Step backward"
                    disabled={!timeline || position < 0}
                    onClick={() => seek(position - 1)}
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    className="play-button"
                    aria-label={playing ? 'Pause' : 'Play'}
                    disabled={!timeline || position === finalIndex}
                    onClick={() => setPlaying((p) => !p)}
                  >
                    {playing ? <Pause size={18} /> : <Play size={18} />}
                  </button>
                  <button
                    aria-label="Step forward"
                    disabled={!timeline || position === finalIndex}
                    onClick={() => seek(position + 1)}
                  >
                    <ChevronRight size={20} />
                  </button>
                  <button
                    aria-label="Jump to end"
                    disabled={!timeline}
                    onClick={() => seek(finalIndex)}
                  >
                    <SkipForward size={18} />
                  </button>
                </div>
                <div className="step-counter">
                  STEP <strong data-testid="step-number">{position + 1}</strong>
                  <span>/ {timeline?.events.length ?? 0}</span>
                </div>
                <label className="speed">
                  Speed
                  <select
                    aria-label="Playback speed"
                    value={playback.speed}
                    onChange={(e) => playback.setSpeed(Number(e.target.value))}
                  >
                    {[1, 5, 10, 20, 50, 100].map((v) => (
                      <option key={v} value={v}>
                        {v} steps/s
                      </option>
                    ))}
                  </select>
                </label>
                <button aria-label="Reset playback" onClick={() => seek(-1)}>
                  <RotateCcw size={16} />
                </button>
              </div>
              <input
                className="timeline"
                aria-label="Timeline"
                type="range"
                min="-1"
                max={finalIndex}
                value={position}
                disabled={!timeline}
                onChange={(e) => seek(Number(e.target.value))}
              />
              <div className="timeline-footer">
                <span>
                  {event?.stage ?? 'Ready'} · {event?.op ?? 'start'}
                </span>
                <label>
                  <input
                    type="checkbox"
                    checked={playback.pauseStages}
                    onChange={(e) => playback.setPauseStages(e.target.checked)}
                  />
                  Pause at stage boundaries
                </label>
              </div>
            </section>
            <div className="metrics">
              {[
                ['Traversable', m.traversable],
                ['Visited', m.visited],
                ['Passages', m.edges],
                ['Cycles', m.cycles],
                ['Dead ends', `${m.deadEnds} / ${m.avoidable}`],
                ['Path length', state.path ? `${m.solution} moves` : '—'],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                  {label === 'Dead ends' && <small>total / avoidable</small>}
                </div>
              ))}
            </div>
            <section className="panel pipeline">
              <div className="section-title">
                <h3>The pipeline</h3>
                <span className="muted">Choose a stage to inspect</span>
              </div>
              <div className="stage-list">
                {stages.map((stage, i) => (
                  <button
                    key={stage}
                    disabled={!stageStarts.some((s) => s.stage === stage)}
                    className={event?.stage === stage ? 'active' : ''}
                    onClick={() => seek(stageStarts.find((s) => s.stage === stage)!.index)}
                  >
                    <span>{i + 1}</span>
                    {stage}
                  </button>
                ))}
              </div>
              <p className="muted">
                DFS builds the maze. BFS finds the shortest path because every move has equal cost.
                Cycles = passages − traversable cells + connected components ({m.components}).
              </p>
            </section>
          </section>
          <aside className="inspection-column">
            <Explanation state={state} event={event} config={config} />
            <section className="inspector-tabs">
              <button
                className={tab === 'inspect' ? 'active' : ''}
                onClick={() => setTab('inspect')}
              >
                Bitmask
              </button>
              <button className={tab === 'output' ? 'active' : ''} onClick={() => setTab('output')}>
                Hex output
              </button>
              <button className={tab === 'events' ? 'active' : ''} onClick={() => setTab('events')}>
                Event log
              </button>
            </section>
            {tab === 'inspect' ? (
              <Bitmask state={state} config={config} selected={selected} event={event} />
            ) : tab === 'output' ? (
              <section className="panel output">
                <h3>{state.complete ? 'Final output' : 'Intermediate preview'}</h3>
                <p className="muted">
                  {state.complete
                    ? 'Python file format · final newline included'
                    : 'Wall values so far. No final solution yet.'}
                </p>
                <pre>{state.complete ? state.output : serialize(state, config)}</pre>
                <button
                  className="secondary"
                  disabled={!state.complete || !!state.error}
                  onClick={() => download(state.output, config.outputFile)}
                >
                  <Download size={15} />
                  Download maze
                </button>
              </section>
            ) : (
              <section className="panel event-log">
                <h3>Event log</h3>
                <p className="muted">Showing nearby events. Select one to restore its state.</p>
                <div>
                  {timeline?.events
                    .slice(Math.max(0, position - 15), Math.max(0, position - 15) + 45)
                    .map((e, i) => {
                      const n = Math.max(0, position - 15) + i;
                      return (
                        <button
                          key={n}
                          className={n === position ? 'active' : ''}
                          onClick={() => seek(n)}
                        >
                          <small>
                            {n + 1} · {e.stage} · {e.op}
                          </small>
                          {e.text}
                        </button>
                      );
                    })}
                </div>
              </section>
            )}
          </aside>
        </div>
        <footer>
          <span>
            <Command size={14} /> Space to play / pause · ← → to step
          </span>
          <span>
            Inspired by the 42 A-Maze-ing Python project <span className="footer-dot">·</span> Runs
            entirely in your browser
          </span>
        </footer>
      </main>
    </>
  );
}
