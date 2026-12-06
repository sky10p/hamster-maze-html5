import { MAX_SPRITES, MAZE_DIMENSION_X, MAZE_DIMENSION_Y } from "../constants/constants";
import { random } from "../utils/random";
import { createCollectible, type Collectible } from "./Collectible";
import { Maze } from "./Maze";
import type { GameEvent, GameProperties, Movement, PlayerNumber, PlayerProperties } from "./models";
import { Position } from "./Position";

function createPlayer(): PlayerProperties {
  return { position: new Position(0, 0), score: 0, wallsCanJump: 0 };
}

const steps = {
  TOP: { x: 0, y: -1, wall: "top" },
  RIGHT: { x: 1, y: 0, wall: "right" },
  BOTTOM: { x: 0, y: 1, wall: "bottom" },
  LEFT: { x: -1, y: 0, wall: "left" },
} as const;

export class Game {
  isGameStarted = false;
  readonly maze = new Maze(MAZE_DIMENSION_X, MAZE_DIMENSION_Y);
  readonly gameProperties: GameProperties = {
    player1Properties: createPlayer(),
    player2Properties: createPlayer(),
  };
  collectibles: Collectible[] = [];

  private spawnTimer?: ReturnType<typeof setTimeout>;
  private nextSpawnAt = 0;
  private spawnDelayRemaining = 0;
  private isPaused = false;
  private hasSpawned = false;

  constructor(private readonly onChange: (event: GameEvent) => void = () => {}) {}

  start() {
    this.clearSpawnTimer();
    this.isGameStarted = true;
    this.isPaused = false;
    this.hasSpawned = false;
    this.collectibles = [];
    this.maze.initialize();
    this.maze.generate();

    const cells = this.maze.getCells();
    const first = random(cells.length);
    const second = (first + 1 + random(cells.length - 1)) % cells.length;
    const { player1Properties, player2Properties } = this.gameProperties;
    Object.assign(player1Properties, {
      position: cells[first].position, score: 0, wallsCanJump: 0, movement: undefined,
    });
    Object.assign(player2Properties, {
      position: cells[second].position, score: 0, wallsCanJump: 0, movement: undefined,
    });
    this.updateCell(player1Properties.position);
    this.updateCell(player2Properties.position);
    this.scheduleSpawn(1000);
    this.onChange({ type: "start" });
  }

  pause() {
    if (!this.isGameStarted || this.isPaused) return;
    this.isPaused = true;
    this.spawnDelayRemaining = Math.max(0, this.nextSpawnAt - Date.now());
    this.clearSpawnTimer();
  }

  resume() {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.scheduleSpawn(this.spawnDelayRemaining);
  }

  move(playerNumber: PlayerNumber, movement: Movement) {
    if (!this.isGameStarted || this.isPaused) return;

    const player = this.getPlayer(playerNumber);
    const current = player.position;
    const step = steps[movement];
    const next = new Position(current.x + step.x, current.y + step.y);
    if (next.x < 0 || next.x >= this.maze.dimensionX ||
        next.y < 0 || next.y >= this.maze.dimensionY) {
      this.onChange({ type: "blocked", player: playerNumber, direction: movement });
      return;
    }

    const crossesWall = this.maze.getCell(current).walls[step.wall];
    if (crossesWall && player.wallsCanJump === 0) {
      this.onChange({ type: "blocked", player: playerNumber, direction: movement });
      return;
    }

    if (crossesWall) player.wallsCanJump--;
    player.movement = movement;
    player.position = next;
    this.updateCell(current);
    this.updateCell(next);

    const collectible = this.collectibles.find((item) => item.position.equals(next));
    if (collectible) {
      player.score++;
      player.wallsCanJump += collectible.wallsJumpPowerup;
      this.collectibles = this.collectibles.filter((item) => item !== collectible);
    }

    this.onChange({
      type: "move", player: playerNumber, direction: movement, from: current, to: next,
      crossedWall: crossesWall, collected: collectible,
    });
  }

  grantWallPasses(playerNumber: PlayerNumber) {
    if (!this.isGameStarted || this.isPaused) return;
    this.getPlayer(playerNumber).wallsCanJump += 10;
    this.onChange({ type: "passes", player: playerNumber });
  }

  private getPlayer(playerNumber: PlayerNumber) {
    return playerNumber === 1
      ? this.gameProperties.player1Properties
      : this.gameProperties.player2Properties;
  }

  private updateCell(position: Position) {
    const first = this.getPlayer(1).position.equals(position);
    const second = this.getPlayer(2).position.equals(position);
    this.maze.getCell(position).state = first
      ? (second ? "BOTH" : "PLAYER_1")
      : (second ? "PLAYER_2" : "EMPTY");
  }

  private clearSpawnTimer() {
    clearTimeout(this.spawnTimer);
    this.spawnTimer = undefined;
  }

  private scheduleSpawn(delay: number) {
    this.nextSpawnAt = Date.now() + delay;
    this.spawnTimer = setTimeout(() => {
      this.addCollectible();
      this.scheduleSpawn(1000 + random(9000));
    }, delay);
  }

  private addCollectible() {
    if (this.collectibles.length >= MAX_SPRITES) return;

    const openCells = this.maze.getCells().filter((cell) =>
      cell.state === "EMPTY" && !this.collectibles.some((item) => item.position.equals(cell.position)),
    );
    if (openCells.length === 0) return;

    const position = openCells[random(openCells.length)].position;
    const kind = this.hasSpawned && random(7) === 6 ? "wheel" : "fruit";
    this.collectibles.push(createCollectible(position, kind));
    this.hasSpawned = true;
    this.onChange({ type: "spawn" });
  }
}
