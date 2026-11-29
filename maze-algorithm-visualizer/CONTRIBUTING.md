# Contributing

## Setup and project structure

Use Node.js 22.12+ and npm. Run `npm ci`, then `npm run dev`. Install Chromium once with `npx playwright install chromium` for end-to-end tests. The README describes each source module and the original Python source mapping.

Keep changes within this application. Do not modify the adjacent Python project or initialize a nested repository. The Python implementation is the behavioral reference, including seemingly unusual details such as the fallback pass stopping at two cycles and integer seed conversion.

## Development workflow

1. Identify the source behavior and the event/state affected by your change.
2. Modify the engine independently of presentation where possible.
3. Add tests for behavior or invariants that could regress.
4. Update explanations, pseudocode, and documentation together.
5. Run `npm run format`, `npm run lint`, `npm test`, `npm run test:e2e`, and `npm run build`.
6. Inspect desktop and mobile layouts, keyboard controls, comparison, and download behavior in a browser.

## Code style

Use strict TypeScript with explicit types at module boundaries. Prettier controls formatting; ESLint checks code. Prefer named operations and small components. Keep runtime dependencies modest and avoid external services or fonts. UI and documentation must stay in English. Use labeled controls, visible focus, and symbols/text in addition to color. Avoid automatic playback or motion.

## Adding events or stages

- Extend the stage list in `history.ts` only when a distinct source stage warrants it.
- Add state fields and their initial values to the `State` schema and `initialState`.
- Use the simulator’s `set`, `at`, and `splice` mutation helpers. They record the inverse before mutating. Do not directly mutate state without recording the change.
- Call `emit` at each meaningful operation. Include a concise explanation, operation name, and affected cells.
- Update the pseudocode mapping in `Inspector.tsx` and any relevant visual state.
- Add a forward/inverse test and a timeline-seek test. Verify that replaying a recorded event never calls randomness.
- Preserve stage navigation across generation attempts, and ensure the completion flag is set only after valid output serialization.

## Determinism and reversible playback

All randomness belongs to a simulation’s seeded generator. Do not use `Math.random`, dates, or global mutable state in the engine. Fresh seed creation belongs to configuration, and the resolved seed must be visible. Preserve stable neighbor and pattern-origin ordering. Do not restart the random stream between generation attempts.

Events must include enough information to reverse every state change. Preserve both representations of a shared wall in one opening event, and both inverse bits in rollback. Use splice/index deltas for frequently changing collections. Keep the checkpoint cache bounded. Never copy a complete grid for every minor event.

Configuration changes must create new timelines. Worker callbacks and playback timers must not mutate a replacement simulation. Retain the browser regression test covering a configuration change during active playback. Do not claim Python seed parity without independent cross-language verification.

## Testing expectations

Test closed outer boundaries, matching shared walls, blocked pattern cells, reachability, perfect-mode tree edges, non-perfect cycles and avoidable dead ends, and the absence of fully open 3×3 windows. Verify shortest-path lengths with an independent traversal, and explicitly confirm BFS emits no grid changes. Exercise normalized seeds, malformed config lines, exact output footer/newline formatting, reverse/forward restoration, and large seeks using checkpoints.

Browser tests should cover generation, stepping in both directions, applying a new mode, completing BFS, comparison, final output availability, timer cancellation, and responsive layout. Add a regression case for each observed functional failure. Do not replace a strong assertion with a weaker one to hide failures.

## Pull requests and milestones

Explain the behavior changed, the source rule it preserves, and the checks run. Include before/after screenshots for visual changes and note any seed-output changes. Keep algorithm changes separate from unrelated design updates. Do not commit generated dependencies, build output, or browser test traces.

Suggested implementation commit sequence:

1. `chore: scaffold React TypeScript Vite app and tooling`
2. `feat: port maze algorithms with invariant tests`
3. `feat: add reversible event history and playback`
4. `feat: visualize maze state and algorithm operations`
5. `feat: add config comparison and output tools`
6. `docs: document parity limits and verify application`

Push changes only to authorized branches. Deployment is managed separately by the repository owner.
