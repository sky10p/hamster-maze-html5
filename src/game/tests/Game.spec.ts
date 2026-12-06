import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_SPRITES } from "../../constants/constants";
import { Game } from "../Game";
import { Position } from "../Position";

function createGame() {
  const graphics = {
    clearRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    fillRect() {},
    stroke() {},
  };
  const canvas = { width: 850, height: 450, getContext: () => graphics } as unknown as HTMLCanvasElement;
  const image = { complete: false, naturalWidth: 0 } as HTMLImageElement;
  const createPlayer = () => ({
    score: 0, wallsCanJump: 0, position: new Position(0, 0), sprite: image,
  });
  return new Game(
    canvas,
    { player1Properties: createPlayer(), player2Properties: createPlayer() },
    { fruit: image, wheel: image },
  );
}

describe("Game", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("spawns fruit one second into play and caps collectibles at five", () => {
    const game = createGame();
    vi.advanceTimersByTime(10_000);
    expect(game.sprites).toHaveLength(0);

    game.start();
    vi.advanceTimersByTime(999);
    expect(game.sprites).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(game.sprites).toHaveLength(1);
    expect(game.sprites[0].wallsJumpPowerup).toBe(0);
    expect(game.maze.getCell(game.sprites[0].position).state).toBe("EMPTY");

    vi.advanceTimersByTime(60_000);
    expect(game.sprites).toHaveLength(MAX_SPRITES);
    expect(new Set(game.sprites.map(({ position }) => position.hashCode())).size).toBe(MAX_SPRITES);
  });

  it("clears the previous match and starts a single new spawn timer after repeated restarts", () => {
    const game = createGame();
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
    expect(game.sprites).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(game.sprites).toHaveLength(1);
  });

  it("preserves the match and remaining time to spawn when restart is cancelled", () => {
    const game = createGame();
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
    expect(game.sprites).toHaveLength(0);

    game.resume();
    vi.advanceTimersByTime(249);
    expect(game.sprites).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(game.sprites).toHaveLength(1);
  });

  it("spends a wall pass on an interior wall but blocks the outer edge", () => {
    const game = createGame();
    game.start();
    const player = game.gameProperties.player1Properties;
    game.maze.getCell(player.position).state = "EMPTY";
    player.position = new Position(0, 0);
    const corner = game.maze.getCell(player.position);
    corner.state = "PLAYER_1";
    corner.walls.right = true;
    player.wallsCanJump = 2;

    game.move(1, "LEFT");
    game.move(1, "TOP");
    expect(player.position).toEqual(new Position(0, 0));
    expect(player.wallsCanJump).toBe(2);

    game.move(1, "RIGHT");
    expect(player.position).toEqual(new Position(1, 0));
    expect(player.wallsCanJump).toBe(1);
  });

  it("awards points for each collectible and grants extra passes for a wheel", () => {
    const game = createGame();
    game.start();
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    vi.advanceTimersByTime(10_910);
    const [fruit, wheel] = game.sprites;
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

    expect(game.sprites).toHaveLength(0);
    expect(player.score).toBe(2);
    expect(wheel.wallsJumpPowerup).toBe(9);
    expect(player.wallsCanJump).toBe(wheel.wallsJumpPowerup);
  });
});
