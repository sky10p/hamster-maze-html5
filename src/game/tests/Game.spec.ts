import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_SPRITES } from "../../constants/constants";
import { Game } from "../Game";
import type { GameEvent } from "../models";
import { directionOrder, legalStep } from "../movement";
import * as portals from "../portals";
import { Position } from "../Position";

function firstOpenStep(game: Game) {
  const white = game.gameProperties.player2Properties;
  for (const direction of directionOrder) {
    const step = legalStep(game.maze, white.position, direction, 0);
    if (step) return { direction, position: step.to };
  }
  throw new Error("Generated maze must offer the white hamster an open step.");
}

describe("Game", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("starts with fruit and caps timed spawns at five collectibles", () => {
    const game = new Game();
    vi.advanceTimersByTime(10_000);
    expect(game.collectibles).toHaveLength(0);

    game.start();
    expect(game.collectibles).toHaveLength(1);
    expect(game.collectibles[0]).toMatchObject({ kind: "fruit", wallsJumpPowerup: 0 });
    expect(game.maze.getCell(game.collectibles[0].position).state).toBe("EMPTY");
    vi.advanceTimersByTime(999);
    expect(game.collectibles).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(game.collectibles).toHaveLength(2);

    vi.advanceTimersByTime(60_000);
    expect(game.collectibles).toHaveLength(MAX_SPRITES);
    expect(new Set(game.collectibles.map(({ position }) => position.hashCode())).size).toBe(MAX_SPRITES);
  });

  it.each([0, MAX_SPRITES - 1])("replaces the last fruit immediately with %i wheels on the board", (wheelCount) => {
    const game = new Game();
    game.start();
    const { direction, position } = firstOpenStep(game);
    const fruit = { kind: "fruit", fruit: "apple", position, wallsJumpPowerup: 0 } as const;
    const wheels = game.maze.getCells()
      .filter((cell) => cell.state === "EMPTY" && !cell.position.equals(position))
      .slice(0, wheelCount)
      .map((cell) => ({ kind: "wheel", position: cell.position, wallsJumpPowerup: 3 } as const));
    game.collectibles = [fruit, ...wheels];
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    vi.advanceTimersByTime(800);

    game.move(2, direction);

    expect(game.gameProperties.player2Properties).toMatchObject({ score: 1, wallsCanJump: 0 });
    expect(game.pickupsUntilPortalRefresh).toBe(4);
    const replacements = game.collectibles.filter((item) => item.kind === "fruit");
    expect(replacements).toHaveLength(1);
    expect(replacements[0].position.equals(position)).toBe(false);
    expect(game.maze.getCell(replacements[0].position).state).toBe("EMPTY");
    expect(game.collectibles.filter((item) => item.kind === "wheel")).toEqual(wheels);
    expect(new Set(game.collectibles.map((item) => item.position.hashCode())).size).toBe(wheelCount + 1);
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(199);
    expect(game.collectibles).toHaveLength(wheelCount + 1);
    vi.advanceTimersByTime(1);
    expect(game.collectibles).toHaveLength(Math.min(wheelCount + 2, MAX_SPRITES));
  });

  it("clears the previous match and starts a single new spawn timer after repeated restarts", () => {
    const game = new Game();
    game.start();
    vi.advanceTimersByTime(1000);
    const cells = game.maze.getCells();
    game.grantWallPasses(1);
    game.gameProperties.player2Properties.score = 3;

    game.start();
    vi.advanceTimersByTime(750);
    game.start();

    expect(game.maze.getCells()[0]).not.toBe(cells[0]);
    expect(game.gameProperties.player1Properties.wallsCanJump).toBe(0);
    expect(game.gameProperties.player2Properties.score).toBe(0);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(999);
    expect(game.collectibles).toHaveLength(1);
    expect(game.collectibles[0].kind).toBe("fruit");
    vi.advanceTimersByTime(1);
    expect(game.collectibles).toHaveLength(2);
  });

  it("preserves the match and remaining time to spawn when restart is cancelled", () => {
    const game = new Game();
    game.start();
    const player = game.gameProperties.player1Properties;
    const position = player.position;
    const [fruit] = game.collectibles;

    vi.advanceTimersByTime(750);
    game.pause();
    game.move(1, "TOP");
    game.grantWallPasses(1);
    vi.advanceTimersByTime(5000);
    expect(player.position).toBe(position);
    expect(player.wallsCanJump).toBe(0);
    expect(game.collectibles).toEqual([fruit]);

    game.resume();
    vi.advanceTimersByTime(249);
    expect(game.collectibles).toEqual([fruit]);
    vi.advanceTimersByTime(1);
    expect(game.collectibles).toHaveLength(2);
  });

  it("reports blocked edges without consuming a pass and reports the final interior crossing", () => {
    vi.spyOn(portals, "generatePortals").mockReturnValue(portals.EMPTY_PORTALS);
    const events = vi.fn<(event: GameEvent) => void>();
    const game = new Game(events);
    game.start();
    const player = game.gameProperties.player1Properties;
    game.maze.getCell(player.position).state = "EMPTY";
    player.position = new Position(0, 0);
    const corner = game.maze.getCell(player.position);
    corner.state = "PLAYER_1";
    const next = new Position(1, 0);
    corner.walls.right = true;
    game.maze.getCell(next).walls.left = true;
    player.wallsCanJump = 1;

    game.move(1, "LEFT");
    game.move(1, "TOP");
    expect(player.position).toEqual(new Position(0, 0));
    expect(player.wallsCanJump).toBe(1);
    expect(events).toHaveBeenLastCalledWith({ type: "blocked", player: 1, direction: "TOP" });

    game.move(1, "RIGHT");
    expect(player.position).toEqual(next);
    expect(player.wallsCanJump).toBe(0);
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "move", player: 1, from: new Position(0, 0), to: next, crossedWall: true,
    }));

    game.move(1, "LEFT");
    expect(player.position).toEqual(next);
    expect(events).toHaveBeenLastCalledWith({ type: "blocked", player: 1, direction: "LEFT" });
  });

  it("reports the collected wheel and clears the charge and view state on restart", () => {
    const events = vi.fn<(event: GameEvent) => void>();
    const game = new Game(events);
    game.start();
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    vi.advanceTimersByTime(1000);
    const [fruit, wheel] = game.collectibles;
    const player = game.gameProperties.player1Properties;

    for (const { position } of [fruit, wheel]) {
      game.maze.getCell(player.position).state = "EMPTY";
      const direction = position.x === 0 ? "LEFT" : "RIGHT";
      player.position = new Position(position.x === 0 ? 1 : position.x - 1, position.y);
      const current = game.maze.getCell(player.position);
      current.state = "PLAYER_1";
      game.maze.breakWall(current, game.maze.getCell(position));
      game.move(1, direction);
    }

    expect(game.collectibles).toHaveLength(1);
    expect(game.collectibles[0].kind).toBe("fruit");
    expect(player.score).toBe(2);
    expect(wheel.wallsJumpPowerup).toBe(9);
    expect(player.wallsCanJump).toBe(wheel.wallsJumpPowerup);
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "move", player: 1, collected: wheel, crossedWall: false,
    }));

    game.start();
    expect(events).toHaveBeenLastCalledWith({ type: "start" });
    expect(player).toMatchObject({ score: 0, wallsCanJump: 0, movement: undefined });
    expect(game.collectibles).toHaveLength(1);
    expect(game.collectibles[0].kind).toBe("fruit");
  });

  it("lets the AI earn passes from a wheel while rejecting manual movement and pass grants", () => {
    const events = vi.fn<(event: GameEvent) => void>();
    const game = new Game(events);
    game.start("solo");
    const white = game.gameProperties.player2Properties;
    const from = white.position;
    const { direction, position } = firstOpenStep(game);
    game.collectibles = [{ kind: "wheel", position, wallsJumpPowerup: 3 }];

    game.move(2, direction);
    game.grantWallPasses(2);
    vi.advanceTimersByTime(249);
    expect(white).toMatchObject({ position: from, score: 0, wallsCanJump: 0 });

    vi.advanceTimersByTime(1);
    expect(white).toMatchObject({ position, score: 1, wallsCanJump: 3 });
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "move", player: 2, collected: { kind: "wheel", position, wallsJumpPowerup: 3 },
    }));
  });

  it("reroutes when the brown hamster takes its target before the next step", () => {
    const game = new Game();
    game.start("solo");
    const { player1Properties: brown, player2Properties: white } = game.gameProperties;
    game.maze.getCell(brown.position).state = "EMPTY";
    game.maze.getCell(white.position).state = "EMPTY";
    brown.position = new Position(2, 0);
    white.position = new Position(0, 0);
    game.maze.getCell(brown.position).state = "PLAYER_1";
    game.maze.getCell(white.position).state = "PLAYER_2";

    const first = new Position(1, 0);
    const second = new Position(0, 1);
    game.maze.breakWall(game.maze.getCell(brown.position), game.maze.getCell(first));
    game.maze.breakWall(game.maze.getCell(white.position), game.maze.getCell(first));
    game.maze.breakWall(game.maze.getCell(white.position), game.maze.getCell(second));
    game.collectibles = [first, second].map((position) => ({
      kind: "fruit", fruit: "apple", position, wallsJumpPowerup: 0,
    }));

    game.move(1, "LEFT");
    expect(game.collectibles.map((item) => item.position)).toEqual([second]);
    vi.advanceTimersByTime(250);
    expect(brown.score).toBe(1);
    expect(white.position).toEqual(second);
    expect(white.score).toBe(1);
    expect(white.wallsCanJump).toBe(0);
    expect(game.collectibles).toHaveLength(1);
    expect(game.collectibles[0].kind).toBe("fruit");
    expect(game.collectibles[0].position.equals(second)).toBe(false);
  });

  it("resumes a paused solo match with a fresh 250 ms delay", () => {
    const game = new Game();
    game.start("solo");
    const white = game.gameProperties.player2Properties;
    const from = white.position;
    const { position } = firstOpenStep(game);
    game.collectibles = [{ kind: "fruit", fruit: "apple", position, wallsJumpPowerup: 0 }];
    game.pause();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(3000);
    expect(white.position).toBe(from);

    game.resume();
    vi.advanceTimersByTime(249);
    expect(white.position).toBe(from);
    vi.advanceTimersByTime(1);
    expect(white.position).toEqual(position);
    expect(white.score).toBe(1);
  });

  it("keeps a single AI timer across restarts and removes it when returning to two players", () => {
    const game = new Game();
    game.start("ai-vs-ai");
    game.start();
    expect(game.mode).toBe("ai-vs-ai");
    expect(vi.getTimerCount()).toBe(2); // One spawn timer and one shared AI timer.
    game.start("solo");
    game.start();
    game.start("solo");
    expect(game.mode).toBe("solo");
    expect(vi.getTimerCount()).toBe(2); // One spawn timer and one AI timer.

    game.start("two-player");
    game.start();
    expect(game.mode).toBe("two-player");
    expect(vi.getTimerCount()).toBe(1);
    const white = game.gameProperties.player2Properties;
    const from = white.position;
    const { direction, position } = firstOpenStep(game);
    game.collectibles = [{ kind: "fruit", fruit: "apple", position, wallsJumpPowerup: 0 }];
    vi.advanceTimersByTime(500);
    expect(white.position).toBe(from);

    game.move(2, direction);
    game.grantWallPasses(2);
    expect(white).toMatchObject({ position, score: 1, wallsCanJump: 10 });
  });

  it("lets both AIs collect wheels and alternate priority while rejecting keyboard controls", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const events = vi.fn<(event: GameEvent) => void>();
    const game = new Game(events);
    game.start("ai-vs-ai");
    const { player1Properties: brown, player2Properties: white } = game.gameProperties;
    const starts = [new Position(2, 2), new Position(20, 10)];
    const targets = [new Position(3, 2), new Position(21, 10)];
    for (const [index, player] of [brown, white].entries()) {
      game.maze.getCell(player.position).state = "EMPTY";
      player.position = starts[index];
      const current = game.maze.getCell(player.position);
      current.state = index === 0 ? "PLAYER_1" : "PLAYER_2";
      game.maze.breakWall(current, game.maze.getCell(targets[index]));
    }
    game.collectibles = targets.map((position) => ({ kind: "wheel", position, wallsJumpPowerup: 3 }));

    game.move(1, "RIGHT");
    game.move(2, "RIGHT");
    game.grantWallPasses(1);
    game.grantWallPasses(2);
    expect(brown).toMatchObject({ position: starts[0], score: 0, wallsCanJump: 0 });
    expect(white).toMatchObject({ position: starts[1], score: 0, wallsCanJump: 0 });

    vi.advanceTimersByTime(250);
    expect(brown).toMatchObject({ position: targets[0], score: 1, wallsCanJump: 3 });
    expect(white).toMatchObject({ position: targets[1], score: 1, wallsCanJump: 3 });
    game.collectibles = starts.map((position) => ({ kind: "fruit", fruit: "apple", position, wallsJumpPowerup: 0 }));
    vi.advanceTimersByTime(250);

    const moves = events.mock.calls.flatMap(([event]) => event.type === "move" ? [event.player] : []);
    expect(moves).toEqual([1, 2, 2, 1]);
    expect(brown).toMatchObject({ position: starts[0], score: 2, wallsCanJump: 3 });
    expect(white).toMatchObject({ position: starts[1], score: 2, wallsCanJump: 3 });
  });

  it("pauses, resumes, and stops both AIs together", () => {
    const events = vi.fn<(event: GameEvent) => void>();
    const game = new Game(events);
    game.start("ai-vs-ai");
    game.pause();
    vi.advanceTimersByTime(2500);
    expect(events.mock.calls.map(([event]) => event.type)).toEqual(["start"]);

    game.resume();
    vi.advanceTimersByTime(249);
    expect(events.mock.calls.map(([event]) => event.type)).toEqual(["start"]);
    vi.advanceTimersByTime(1);
    const players = events.mock.calls.flatMap(([event]) => event.type === "move" ? [event.player] : []);
    expect(players.sort()).toEqual([1, 2]);

    game.stop();
    vi.advanceTimersByTime(2500);
    expect(events).toHaveBeenLastCalledWith({ type: "stop" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["running", "paused"])("ends a %s solo match and starts a fresh game after leaving", (state) => {
    const events = vi.fn<(event: GameEvent) => void>();
    const game = new Game(events);
    game.start("solo");
    const white = game.gameProperties.player2Properties;
    const { position } = firstOpenStep(game);
    game.collectibles = [{ kind: "wheel", position, wallsJumpPowerup: 4 }];
    vi.advanceTimersByTime(250);
    expect(white.score).toBe(1);
    expect(white.wallsCanJump).toBe(4);
    expect(vi.getTimerCount()).toBe(2);

    if (state === "paused") game.pause();
    game.stop();
    expect(game.isGameStarted).toBe(false);
    expect(game.mode).toBe("solo");
    expect(white).toMatchObject({ score: 0, wallsCanJump: 0 });
    expect(game.collectibles).toHaveLength(0);
    expect(game.portals.pairs).toHaveLength(0);
    expect(game.pickupsUntilPortalRefresh).toBe(5);
    expect(vi.getTimerCount()).toBe(0);

    game.resume();
    vi.advanceTimersByTime(10_000);
    expect(events).toHaveBeenLastCalledWith({ type: "stop" });
    expect(vi.getTimerCount()).toBe(0);

    game.start("two-player");
    expect(game.isGameStarted).toBe(true);
    expect(game.mode).toBe("two-player");
    expect(game.portals.pairs.length).toBeGreaterThan(0);
    expect(game.pickupsUntilPortalRefresh).toBe(5);
    expect(white).toMatchObject({ score: 0, wallsCanJump: 0 });
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(999);
    expect(game.collectibles).toHaveLength(1);
    expect(game.collectibles[0].kind).toBe("fruit");
    vi.advanceTimersByTime(1);
    expect(game.collectibles).toHaveLength(2);
  });

  it("refreshes after both hamsters collect five items, including a wheel at a portal exit", () => {
    const events = vi.fn<(event: GameEvent) => void>();
    const game = new Game(events);
    game.start();
    const oldLayout = game.portals;
    const [pair] = oldLayout.pairs;
    const [entry, exit] = pair.walls;
    const { player1Properties: brown, player2Properties: white } = game.gameProperties;
    brown.position = entry.negative;
    white.position = exit.positive;
    brown.wallsCanJump = 2;
    const enter = entry.positive.x === entry.negative.x ? "BOTTOM" : "RIGHT";
    const back = exit.positive.x === exit.negative.x ? "TOP" : "LEFT";

    for (let i = 0; i < 2; i++) {
      game.collectibles = [{ kind: "fruit", fruit: "apple", position: exit.positive, wallsJumpPowerup: 0 }];
      game.move(1, enter);
      expect(brown.position).toEqual(exit.positive);
      game.collectibles = [{ kind: "fruit", fruit: "apple", position: entry.negative, wallsJumpPowerup: 0 }];
      game.move(2, back);
      expect(white.position).toEqual(entry.negative);
      game.move(1, back);
      game.move(2, enter);
    }
    expect(game.portals).toBe(oldLayout);
    expect(game.pickupsUntilPortalRefresh).toBe(1);
    expect(brown).toMatchObject({ score: 2, wallsCanJump: 2 });
    expect(white).toMatchObject({ score: 2, wallsCanJump: 0 });

    const wheel = { kind: "wheel", position: exit.positive, wallsJumpPowerup: 3 } as const;
    game.collectibles = [wheel];
    game.pause();
    game.move(1, enter);
    expect(game.portals).toBe(oldLayout);
    expect(game.pickupsUntilPortalRefresh).toBe(1);
    game.resume();
    game.move(1, enter);

    expect(brown).toMatchObject({ position: exit.positive, score: 3, wallsCanJump: 5 });
    expect(game.portals).not.toBe(oldLayout);
    expect(game.pickupsUntilPortalRefresh).toBe(5);
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "move", collected: wheel, portal: { id: pair.id, entry, exit }, portalsChanged: true,
    }));
    expect(events.mock.calls.filter(([event]) => event.type === "move" && event.portalsChanged)).toHaveLength(1);
    for (const key of game.portals.byWall.keys()) expect(oldLayout.byWall.has(key)).toBe(false);
    expect(vi.getTimerCount()).toBe(1);

    const refreshed = game.portals;
    game.start();
    expect(game.portals).not.toBe(refreshed);
    expect(game.pickupsUntilPortalRefresh).toBe(5);
  });

  it("uses the refreshed portals on the next AI tick", () => {
    const start = new Position(4, 4);
    const target = new Position(12, 10);
    const layout = (entrance: Position, exit: Position) => portals.createPortalLayout([{ id: 1, walls: [
      { negative: start, positive: entrance },
      { negative: exit, positive: target },
    ] }]);
    const initial = layout(new Position(5, 4), new Position(11, 10));
    const refreshed = layout(new Position(4, 5), new Position(12, 9));
    vi.spyOn(portals, "generatePortals").mockReturnValueOnce(initial).mockReturnValueOnce(refreshed);

    const events = vi.fn<(event: GameEvent) => void>();
    const game = new Game(events);
    game.start("solo");
    const { player1Properties: brown, player2Properties: white } = game.gameProperties;
    for (const { pairs: [{ walls }] } of [initial, refreshed]) {
      for (const { negative, positive } of walls) {
        const vertical = negative.x !== positive.x;
        game.maze.getCell(negative).walls[vertical ? "right" : "bottom"] = true;
        game.maze.getCell(positive).walls[vertical ? "left" : "top"] = true;
      }
    }

    const first = new Position(28, 14);
    const second = new Position(29, 14);
    brown.position = first;
    white.position = start;
    game.maze.breakWall(game.maze.getCell(first), game.maze.getCell(second));
    for (let pickup = 0; pickup < 5; pickup++) {
      const goingRight = pickup % 2 === 0;
      game.collectibles = [{ kind: "fruit", fruit: "pear", position: goingRight ? second : first, wallsJumpPowerup: 0 }];
      game.move(1, goingRight ? "RIGHT" : "LEFT");
    }
    expect(game.portals).toBe(refreshed);
    expect(white.position).toEqual(start);

    game.collectibles = [{ kind: "wheel", position: target, wallsJumpPowerup: 4 }];
    vi.advanceTimersByTime(250);
    expect(white).toMatchObject({ position: target, score: 1, wallsCanJump: 4 });
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "move", player: 2, direction: "BOTTOM", portal: expect.objectContaining({ entry: refreshed.pairs[0].walls[0] }),
    }));
  });

  it("pivots the trailing AI away in AI vs AI mode while keeping solo mode chasing directly", () => {
    vi.spyOn(portals, "generatePortals").mockReturnValue(portals.EMPTY_PORTALS);
    vi.spyOn(Math, "random").mockReturnValue(0);

    const setupCorridor = (mode: "ai-vs-ai" | "solo") => {
      const game = new Game();
      game.start(mode);
      game.maze.initialize();
      for (let x = 0; x < 7; x++) {
        game.maze.breakWall(game.maze.getCell(new Position(x, 0)), game.maze.getCell(new Position(x + 1, 0)));
      }
      const { player1Properties: brown, player2Properties: white } = game.gameProperties;
      brown.position = new Position(2, 0);
      white.position = new Position(3, 0);
      game.maze.getCell(brown.position).state = "PLAYER_1";
      game.maze.getCell(white.position).state = "PLAYER_2";
      game.collectibles = [{ kind: "fruit", fruit: "apple", position: new Position(0, 0), wallsJumpPowerup: 0 }];
      return { game, brown, white };
    };

    const aiMatch = setupCorridor("ai-vs-ai");
    vi.advanceTimersByTime(250);
    expect(aiMatch.brown.position).toEqual(new Position(1, 0));
    expect(aiMatch.white.position).toEqual(new Position(4, 0));

    const soloMatch = setupCorridor("solo");
    vi.advanceTimersByTime(250);
    expect(soloMatch.white.position).toEqual(new Position(2, 0));
  });
});
