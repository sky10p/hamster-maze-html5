# Hamster Maze HTML5 Game

Hamster Maze is a local two-player game built with TypeScript and the HTML5
Canvas API. Two hamsters compete to collect fruit in a randomly generated maze.

[Watch the before-and-after video](video/hamster-maze-before-after.mp4) or open
the [editable Remotion project](video/README.md).

## Gameplay

Click **Jugar** or press **Enter** to start. Fruit appears one second into the
match. A special wheel awards passes that let a hamster cross interior walls.

| Player | Hamster | Controls |
| --- | --- | --- |
| 1 | Brown | Arrow keys |
| 2 | White | W, A, S, D |

Use **Volver a empezar** to restart. Confirm to generate a new maze and reset both
players' scores and passes. Cancel or press **Escape** to keep playing.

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

Deploy the contents of `dist/` to a static web server.

## Future development

The game can serve as a foundation for a single-player mode with an AI opponent,
using approaches such as A* pathfinding or neural networks.

## Contributing

Fork the repository and submit a pull request with improvements. GitHub Actions
checks the types, tests, and build on pull requests and pushes to `master`.

## License

This project is licensed under the MIT License.
