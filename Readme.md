# Hamster Maze HTML5 Game

**[Play Hamster Maze online on GitHub Pages](https://sky10p.github.io/hamster-maze-html5/)**

Hamster Maze is a game built with TypeScript and animated SVG. Two hamsters
compete to collect fruit in a randomly generated maze.

[Watch the before-and-after video](video/hamster-maze-before-after.mp4) or open
the [editable Remotion project](video/README.md).

## Gameplay

Select **0 jugadores** to watch two AIs compete, **1 jugador** to play against
the AI, or **2 jugadores** to share a keyboard. Click **Jugar** or **Ver partida**,
or press **Enter**. Each match starts with one fruit. Collecting the last fruit
immediately spawns another, and extra items appear on a timer. A special wheel
awards passes that let a hamster cross interior walls.

Every match starts with 1–10 pairs of numbered portals. Move into a marked wall
to emerge at its matching number. Move back into the exit wall to return while
that pair is active. Portal crossings are free, and the whole layout changes
after every five items collected by the two hamsters combined. Fruit and wheels
both count toward the refresh.

| Mode | Brown hamster | White hamster |
| --- | --- | --- |
| 0 players | AI | AI |
| 1 player | Arrow keys (or tap / swipe on mobile) | AI |
| 2 players | Arrow keys *(desktop only)* | W, A, S, D *(desktop only)* |

On mobile touch devices, the game requires landscape orientation (automatically
pausing if rotated to portrait), keeps **1 jugador** and **0 jugadores** (AI vs.
AI) available while showing **2 jugadores** disabled as desktop-only, and lets
you move directly by tapping cells in the maze or swiping (and holding to glide)
without on-screen arrow buttons.

AI hamsters use the current portals and their available wall passes to find
shortcuts to collectibles. They earn passes by collecting wheels and favor a
wheel when two targets cost the same to reach. In **IA contra IA**, the two
hamsters alternate who moves first on each tick, track whether they can beat
their rival to each collectible (peeling off to uncontested items or spending a
pass when it flips a close race), and pivot to a strategic counter-position
covering the opposite side of the maze whenever they cannot win the current
race.

Use **Volver a empezar** to restart or change modes. Confirm to generate a new
maze and reset both scores and passes. Cancel or press **Escape** to resume the
current match.

Use **Inicio** to leave the match and return to the mode selector.

## Getting started

Install Node.js 24 LTS and pnpm 12.26.0, the version pinned in `package.json`.

```bash
git clone git@github.com:sky10p/hamster-maze-html5.git
cd hamster-maze-html5
pnpm install --frozen-lockfile
pnpm start
```

The game opens at <http://127.0.0.1:8080/>. Use `pnpm dev` to start the same
server without opening a browser.

| Command | Purpose |
| --- | --- |
| `pnpm build` | Generate the static site in `dist/`. |
| `pnpm preview` | Serve the built site locally on port 8080. |
| `pnpm typecheck` | Check TypeScript types. |
| `pnpm test` | Run the tests once. |
| `pnpm test:coverage` | Run the tests and save the report in `coverage/`. |

Pushes to `master` automatically build `dist/` and deploy the live game to
[GitHub Pages](https://sky10p.github.io/hamster-maze-html5/) via GitHub Actions.
You can also deploy the contents of `dist/` to any static web server.

## Contributing

Fork the repository and submit a pull request with improvements. GitHub Actions
checks the types, tests, and build on pull requests and pushes to `master`.

## License

This project is licensed under the MIT License.
