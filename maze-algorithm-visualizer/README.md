# A-Maze-ing · Algorithm Lab

A frontend-only React + TypeScript teaching tool for the existing 42 A-Maze-ing Python project. Follow generation and solving one event at a time, reverse any operation, inspect wall bits, and compare perfect and non-perfect mazes. Simulation, configuration, and downloads stay in your browser. No backend, account, database, remote fonts, or runtime external services are used.

![Completed perfect maze with playback and bitmask inspection](docs/preview.png)

## Run locally

Use Node.js 22.12+ (Node 24 is also supported) and npm.

```sh
cd maze-algorithm-visualizer
npm ci
npm run dev
```

Open the URL printed by Vite (normally http://localhost:5173).

```sh
npm test                 # engine, history, configuration, and format tests
npm run lint            # ESLint
npm run format:check    # Prettier
npm run build           # strict TypeScript + production Vite build
npm run preview         # serve dist locally
npx playwright install chromium
npm run test:e2e         # browser smoke tests; starts Vite when needed
```

## Architecture

- `src/engine/config.ts`: KEY=VALUE parser, integer normalization, validation, config export.
- `src/engine/simulator.ts`: deterministic generation and solving, event emission, metrics, serialization.
- `src/engine/history.ts`: explicit state schema, reversible field/index/splice deltas, bounded checkpoint cache.
- `src/engine/worker.ts`: builds event histories off the main browser thread.
- `src/usePlayback.ts`: playback position, timer, speed, stage pauses, and cancellation.
- `src/components/Maze.tsx`: SVG wall grid, state symbols, selection, and keyboard cell inspection.
- `src/components/Inspector.tsx`: explanations, pseudocode, stack/queue, bitmask details.
- `src/App.tsx`: applied versus draft configuration, stage navigation, comparison, output, event log.
- `src/engine/simulator.test.ts` and `tests/smoke.spec.ts`: invariant and end-to-end tests.

The worker records a finite event timeline. Each event contains a stage, operation, explanation, highlighted cells, and reversible patches. Stack pushes/pops and queue changes are splice deltas; individual wall and visited changes are index deltas. Full arrays are replaced only at meaningful resets or list-order changes. Playback never invokes random generation.

History caches at most 24 complete snapshots, at 256-event intervals. Seeking uses the nearest useful cached state, then applies or reverses deltas. Resetting or applying configuration replaces the history, clears playback, detaches worker callbacks, and terminates the previous worker. Timers also check that their history is still active.

## Source behavior and execution order

The source of truth was inspected in `M2/A-maze-ing/mazegen/generator.py`, `maze_config.py`, `maze_display.py`, `a_maze_ing.py`, and `README.md`. The Python project was not modified.

1. **Validation:** positive dimensions, distinct in-bounds endpoints, integer seed, and mode constraints.
2. **42 placement:** try origins sorted stably by Manhattan distance to the central origin. The 7×5 drawing has 20 blocked cells and retains a surrounding one-cell corridor. Below 9×7 it is omitted with a warning. Endpoint conflicts reject a candidate; no valid candidate is an error. Non-perfect mode additionally reserves the centre cell.
3. **Initialization:** all cells start with all four walls closed (`15`).
4. **DFS generation:** start at entry, choose an unvisited eligible neighbor in NESW-derived order using seeded randomness, open both sides of the wall, mark visited, and push. Pop when no eligible neighbor remains. Blocked pattern cells never participate. Fail if not all traversable cells were reached.
5. **Non-perfect passages:** shuffle traversable cells, track degree-one cells with more than one geometric neighbor as avoidable dead ends, and visit degree-one cells. Shuffle each selected cell’s neighbors, skip already open passages, try a closed wall, check touching 3×3 windows, and roll back both wall bits if a window is fully open. Stop when at least two cycles and at most two avoidable dead ends remain. The fallback uses the same shuffled cell list and unshuffled NESW neighbors to reach two cycles; it does not independently continue to reduce dead ends. If constraints still fail, reset the wall grid and retry, continuing the random stream. After 100 unsuccessful attempts, emit a terminal error and disable final download.
6. **BFS search:** dequeue from a FIFO queue, examine NESW neighbors, skip closed walls and previously discovered cells, and record first predecessors, directions, and distances. Stop when the exit is **dequeued**, even if the queue still contains cells. BFS does not change walls. Unit-cost moves make the first discovery distance shortest.
7. **Reconstruction:** walk predecessors backward from exit, collect recorded directions, then reverse the direction string.
8. **Serialization:** uppercase wall hex rows followed by the exact Python footer.

Perfect mode keeps the connected DFS tree. It has exactly one simple path between any two traversable cells, with no cycles. Dead-end branches remain intact after solving. Non-perfect mode adds passages; DFS and BFS are never interchangeable generation choices.

Metrics distinguish total and avoidable dead ends. Independent cycles use `E − V + C`, where `C` is the number of connected components excluding blocked cells. Only once connected does this reduce to `E − V + 1`. A tentative extra opening can temporarily violate an invariant before its recorded rollback.

## Controls and configuration

Deep navy is the default theme. Use the header’s **Light theme / Dark theme** button to switch. The preference is saved locally in your browser when storage is available; switching themes preserves simulation and playback state.

Edit settings, then select **Apply / Generate**. Partial edits do not affect the active history. Import populates the draft; apply it explicitly. Regenerate applies the current draft with a fresh seed. Reset returns the existing history to the beginning. Stage buttons jump to the first occurrence; retries remain individually accessible through the timeline and event log.

- Play/pause, single-event forward/backward, start/end, and a scrubbable timeline.
- 1–100 events per second and optional pause on entering each new stage, including retry boundaries.
- Space plays/pauses; left/right arrows step when not editing a control.
- Focus the maze and use arrow keys to select cells; click also selects.
- Cell symbols accompany colors: `E` entry, `X` exit, `#` blocked, `✓` visited, `·` stack, `●` current, `◇` eligible, `○` queued, `•` path. BFS cells can display distances. Dashed blue selection and purple outlines identify selected/changed cells; amber outlines show cells covered by 3×3 tests.
- The inspector shows stack/queue order (top/front), candidate neighbor order, shuffled traversal order, wall changes, and BFS predecessor/distance.
- Event log displays a bounded window around the current event. The timeline reaches every event.
- No automatic motion starts on load; reduced-motion preference disables transitions and animations.

```ini
# Full-line comments and blank lines are supported.
WIDTH=16
HEIGHT=12
ENTRY=0,0
EXIT=15,11
OUTPUT_FILE=maze.txt
PERFECT=True
SEED=42
```

Coordinates are `x,y`, with `(0,0)` at the upper-left. All keys except `SEED` are mandatory. Unknown, duplicate, missing, and empty values are rejected. Inline comments are not supported. `PERFECT` is case-insensitive. The current Python source uses `int(SEED)`, **not** a text hash or float; the browser accepts signed ASCII decimal integers and underscores between digits, normalizing with BigInt to avoid precision loss. Python’s acceptance of non-ASCII Unicode decimal digits is not implemented.

Non-perfect mode requires `(WIDTH − 1) × (HEIGHT − 1) >= 2`. Pattern placement can independently fail. All generation failures are visible and do not enable output download.

The browser cannot resolve Python filesystem paths or validate parent directories. `OUTPUT_FILE` supplies a download basename; directory portions are stripped, and the browser chooses the download location. Import rejects an output basename equal to the imported config filename; this is a conservative filename check rather than Python’s resolved-path comparison. Comments are accepted on import but are not preserved on export, which creates a canonical configuration.

## Seed parity and comparison

The same normalized seed and applied configuration reproduce the complete event timeline in this implementation. A missing seed uses browser cryptographic randomness to choose a non-negative 63-bit integer, which is displayed and saved into the draft.

**JavaScript and Python do not produce identical seeded mazes.** This app hashes the normalized seed string using FNV-1a into a 32-bit state, then uses Mulberry32, uniform index selection, and Fisher–Yates shuffling. Python uses `random.Random`, its own seed handling, `choice`, and `shuffle`. The algorithm and constraints are preserved; the random stream and resulting maze are not Python-compatible. Different integer seeds can collide after the 32-bit hash.

Comparison uses the same applied dimensions, endpoints, and integer seed for both modes. Each has its own deterministic history. Views align by stage and event offset, clamped to the other stage’s end; reaching the final event shows both final results. The other mode may have no corresponding stage. Non-perfect centre reservation can change pattern placement, so identical initial traversable grids are **not** promised. Comparison errors remain visible.

## Bitmask and output

| Direction | Value | Binary position   |
| --------- | ----- | ----------------- |
| North     | 1     | least significant |
| East      | 2     | second            |
| South     | 4     | third             |
| West      | 8     | most significant  |

Binary is displayed **W S E N**. A 1 is closed; a 0 is open. For an eastward opening, use `left &= ~2` and `right &= ~8`; rollback uses `|= 2` and `|= 8`. Both values and before/after changes appear in the cell inspector.

Final output has exactly HEIGHT lines of WIDTH uppercase hex characters, one blank line, entry coordinates, exit coordinates, and the NESW shortest path. Every line, including the last, ends with `\n`. Intermediate previews are labeled and cannot be downloaded as final output. Final download is enabled only after successful generation, solving, and serialization.

## Performance and limitations

The teaching interface caps grids at **625 cells**, separate from Python’s **1,000,000-cell** limit. The full event list is retained; snapshots are bounded. Complex retry histories use more memory and may take longer to prepare or scrub. Construction happens in a worker, and a new configuration terminates old work. Extremely thin grids are valid but less useful visually because SVG scales to fit its panel. Reloading loses the active history; export the config to reproduce it. The app persists only the theme preference, not simulation data.

## Deploy through GitHub to Vercel

Create and push your GitHub repository yourself. If it contains this parent directory, select `maze-algorithm-visualizer` as the Vercel project’s Root Directory; if the application files are at repository root, use the root. Import that repository in Vercel, select the **Vite** preset, use `npm run build`, and set output directory to `dist`. No environment variables or backend services are needed. This is a single-page interface without client-side routes requiring rewrites.

Vercel supports Vite and Git-provider preview deployments; see the [official Vite deployment documentation](https://vercel.com/docs/frameworks/frontend/vite). Deployment is managed separately from this repository.

## Attribution

Algorithm behavior and wall/file encoding are adapted from the existing **A-Maze-ing** Python project by **makdeniz and mumidill**, created for the 42 curriculum. This visualizer is a separate educational frontend. The inspected source README states MIT licensing, but no LICENSE file was present in the supplied project directory; this app does not invent or replace its authors’ license notice.
