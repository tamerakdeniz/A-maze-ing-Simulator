# A-Maze-ing Simulator

An interactive, frontend-only algorithm lab for the 42 A-Maze-ing Python project, built with React, TypeScript, and Vite.

Explore iterative DFS maze generation, constrained additional passages, BFS shortest-path search, and hexadecimal wall encoding with deterministic, reversible playback. Includes side-by-side mode comparison, configuration import/export, and a default navy theme with a persistent light-theme option.

![Algorithm lab in the default navy theme](maze-algorithm-visualizer/docs/preview.png)

## Get started

Use Node.js 24 (`nvm use` if you use nvm).

```sh
cd maze-algorithm-visualizer
npm ci
npm run dev
```

## Check the application

```sh
cd maze-algorithm-visualizer
npm test
npm run lint
npm run format:check
npm run build
npx playwright install chromium
npm run test:e2e
```

See the [application README](maze-algorithm-visualizer/README.md) for architecture, algorithm behavior, controls, seed parity limitations, and deployment instructions. Read the [contribution guide](maze-algorithm-visualizer/CONTRIBUTING.md) before making changes.

## Vercel configuration

Set the project Root Directory to `maze-algorithm-visualizer`, select the Vite preset, use `npm run build`, and publish `dist`. No environment variables or backend services are required.

## Attribution

Adapted from the A-Maze-ing Python project by **makdeniz and mumidill**, created for the 42 curriculum. The original Python project is not modified or bundled here. JavaScript follows its algorithms and constraints but does not reproduce Python’s exact seeded random sequence.
