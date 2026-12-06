import { MAX_SPRITES, MAZE_DIMENSION_X, MAZE_DIMENSION_Y } from "../constants/constants";
import { random } from "../utils/random";
import { Maze } from "./Maze";
import type { GameProperties, Movement } from "./models";
import { Position } from "./Position";
import { Sprite, type CollectibleImages } from "./Sprite";

type PlayerNumber = 1 | 2;

const steps = {
  TOP: { x: 0, y: -1, wall: "top" },
  RIGHT: { x: 1, y: 0, wall: "right" },
  BOTTOM: { x: 0, y: 1, wall: "bottom" },
  LEFT: { x: -1, y: 0, wall: "left" },
} as const;

export class Game {
  isGameStarted = false;
  readonly maze = new Maze(MAZE_DIMENSION_X, MAZE_DIMENSION_Y);
  sprites: Sprite[] = [];

  private readonly graphics: CanvasRenderingContext2D;
  private spawnTimer?: ReturnType<typeof setTimeout>;
  private nextSpawnAt = 0;
  private spawnDelayRemaining = 0;
  private isPaused = false;
  private hasSpawned = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly gameProperties: GameProperties,
    private readonly collectibleImages: CollectibleImages,
    private readonly onChange: () => void = () => {},
  ) {
    const graphics = canvas.getContext("2d");
    if (!graphics) throw new Error("No 2D canvas context");
    this.graphics = graphics;
  }

  start() {
    this.clearSpawnTimer();
    this.isGameStarted = true;
    this.isPaused = false;
    this.hasSpawned = false;
    this.sprites = [];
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
    this.render();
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
        next.y < 0 || next.y >= this.maze.dimensionY) return;

    const crossesWall = this.maze.getCell(current).walls[step.wall];
    if (crossesWall && player.wallsCanJump === 0) return;

    if (crossesWall) player.wallsCanJump--;
    player.movement = movement;
    player.position = next;
    this.updateCell(current);
    this.updateCell(next);

    const collectible = this.sprites.find((sprite) => sprite.position.equals(next));
    if (collectible) {
      player.score++;
      player.wallsCanJump += collectible.wallsJumpPowerup;
      this.sprites = this.sprites.filter((sprite) => sprite !== collectible);
    }

    this.render();
  }

  grantWallPasses(playerNumber: PlayerNumber) {
    if (!this.isGameStarted || this.isPaused) return;
    this.getPlayer(playerNumber).wallsCanJump += 10;
    this.render();
  }

  render() {
    if (!this.isGameStarted) return;

    const graphics = this.graphics;
    graphics.clearRect(0, 0, this.canvas.width, this.canvas.height);
    graphics.lineWidth = 2.5;
    graphics.lineCap = "round";
    graphics.lineJoin = "round";
    this.maze.draw(graphics, this.gameProperties);
    graphics.stroke();

    for (const sprite of this.sprites) sprite.draw(graphics);
    this.onChange();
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
    if (this.sprites.length >= MAX_SPRITES) return;

    const openCells = this.maze.getCells().filter((cell) =>
      cell.state === "EMPTY" && !this.sprites.some((sprite) => sprite.position.equals(cell.position)),
    );
    if (openCells.length === 0) return;

    const position = openCells[random(openCells.length)].position;
    const kind = this.hasSpawned && random(7) === 6 ? "wheel" : "fruit";
    this.sprites.push(new Sprite(position, this.collectibleImages, kind));
    this.hasSpawned = true;
    this.render();
  }
}
