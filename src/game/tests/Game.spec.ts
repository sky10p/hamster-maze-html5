import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_SPRITES } from "../../constants/constants";
import { Game } from "../Game";
import type { GameEvent } from "../models";
import { Position } from "../Position";

describe("Game", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("spawns fruit one second into play and caps collectibles at five", () => {
    const game = new Game();
    vi.advanceTimersByTime(10_000);
    expect(game.collectibles).toHaveLength(0);

    game.start();
    vi.advanceTimersByTime(999);
    expect(game.collectibles).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(game.collectibles).toHaveLength(1);
    expect(game.collectibles[0]).toMatchObject({ kind: "fruit", wallsJumpPowerup: 0 });
    expect(game.maze.getCell(game.collectibles[0].position).state).toBe("EMPTY");

    vi.advanceTimersByTime(60_000);
    expect(game.collectibles).toHaveLength(MAX_SPRITES);
    expect(new Set(game.collectibles.map(({ position }) => position.hashCode())).size).toBe(MAX_SPRITES);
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
    expect(game.collectibles).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(game.collectibles).toHaveLength(1);
  });

  it("preserves the match and remaining time to spawn when restart is cancelled", () => {
    const game = new Game();
    game.start();
    const player = game.gameProperties.player1Properties;
    const position = player.position;

    vi.advanceTimersByTime(750);
    game.pause();
    game.move(1, "TOP");
    game.grantWallPasses(1);
    vi.advanceTimersByTime(5000);
    expect(player.position).toBe(position);
    expect(player.wallsCanJump).toBe(0);
    expect(game.collectibles).toHaveLength(0);

    game.resume();
    vi.advanceTimersByTime(249);
    expect(game.collectibles).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(game.collectibles).toHaveLength(1);
  });

  it("reports blocked edges without consuming a pass and reports the final interior crossing", () => {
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
    vi.advanceTimersByTime(10_910);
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

    expect(game.collectibles).toHaveLength(0);
    expect(player.score).toBe(2);
    expect(wheel.wallsJumpPowerup).toBe(9);
    expect(player.wallsCanJump).toBe(wheel.wallsJumpPowerup);
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "move", player: 1, collected: wheel, crossedWall: false,
    }));

    game.start();
    expect(events).toHaveBeenLastCalledWith({ type: "start" });
    expect(player).toMatchObject({ score: 0, wallsCanJump: 0, movement: undefined });
    expect(game.collectibles).toHaveLength(0);
  });
});
